// Push-to-talk and spoken replies over /ws, the same protocol as the web HUD:
// {type:start, sample_rate:16000, format:pcm_s16le, channels:1, conversation} → binary PCM16 frames → {type:stop}.
// Replies arrive as binary PCM16 at 16 kHz and are resampled to the output rate here.
using System;
using System.Collections.Concurrent;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace Monosapiens
{
    [RequireComponent(typeof(AudioSource))]
    public class Voice : MonoBehaviour
    {
        static Voice I;
        public static bool Listening { get; private set; }
        public static float Level { get; private set; }      // mic level 0..1 (for the HUD core glow)
        public static float OutLevel { get; private set; }   // speaker level 0..1

        AudioClip mic;
        string device;
        int micRate, lastPos;
        float resampleAcc;
        readonly System.Collections.Generic.List<short> pending = new();
        readonly ConcurrentQueue<float> play = new();
        int outRate;
        double outPhase;
        float lastSample, nextSample;
        bool haveNext;
        byte leftover; bool hasLeftover;

        void Awake()
        {
            I = this;
            outRate = AudioSettings.outputSampleRate;
            var src = GetComponent<AudioSource>();
            src.playOnAwake = true; src.loop = true; src.spatialBlend = 0;
            src.clip = AudioClip.Create("tts", 16000, 1, outRate, false);
            src.Play();
            Live.Audio += OnAudio;
        }

        void OnDestroy() => Live.Audio -= OnAudio;

        public static void Toggle() { if (I == null) return; if (Listening) I.StopTalk(); else I.StartTalk(); }

        void StartTalk()
        {
            if (!Live.Connected) { Toasts.Show("Voice needs the Monosapiens server. Reconnecting…", true); return; }
            if (Microphone.devices.Length == 0) { Toasts.Show("No microphone found.", true); return; }
            device = Microphone.devices[0];
            Microphone.GetDeviceCaps(device, out var minF, out var maxF);
            micRate = (minF == 0 && maxF == 0) ? 16000 : Mathf.Clamp(16000, minF, maxF);
            mic = Microphone.Start(device, true, 10, micRate);
            micRate = mic.frequency; lastPos = 0; resampleAcc = 0; pending.Clear();
            while (play.TryDequeue(out _)) { }   // talking over a reply stops it
            _ = Live.Send(new JObject { ["type"] = "start", ["sample_rate"] = 16000, ["format"] = "pcm_s16le", ["channels"] = 1, ["conversation"] = "monosapiens-main" });
            Listening = true;
            Moments.Agent("listening", null);
        }

        void StopTalk()
        {
            Pull();
            Flush(true);
            Microphone.End(device);
            Listening = false;
            _ = Live.Send(new JObject { ["type"] = "stop" });
            Moments.Agent("thinking", null);
        }

        void Update()
        {
            if (!Listening) { Level = Mathf.Lerp(Level, 0, Time.deltaTime * 6); return; }
            Pull();
            Flush(false);
        }

        // Read new mic samples, downsample to 16 kHz (box filter), queue as PCM16.
        void Pull()
        {
            if (mic == null) return;
            int pos = Microphone.GetPosition(device);
            if (pos == lastPos) return;
            int n = pos > lastPos ? pos - lastPos : mic.samples - lastPos + pos;
            var buf = new float[n];
            if (pos > lastPos) mic.GetData(buf, lastPos);
            else
            {
                var a = new float[mic.samples - lastPos]; mic.GetData(a, lastPos);
                var b = new float[pos]; if (pos > 0) mic.GetData(b, 0);
                a.CopyTo(buf, 0); b.CopyTo(buf, a.Length);
            }
            lastPos = pos;
            float step = 16000f / micRate, sum = 0, peak = 0; int cnt = 0;
            foreach (var s in buf)
            {
                sum += s; cnt++; resampleAcc += step; peak = Mathf.Max(peak, Mathf.Abs(s));
                if (resampleAcc >= 1) { resampleAcc -= 1; pending.Add((short)Mathf.Clamp(sum / cnt * 32767f, -32768, 32767)); sum = 0; cnt = 0; }
            }
            Level = Mathf.Lerp(Level, Mathf.Clamp01(peak * 3), .5f);
        }

        void Flush(bool all)
        {
            const int chunk = 1280; // 80 ms, same as the web HUD
            while (pending.Count >= chunk || (all && pending.Count > 0))
            {
                int k = Math.Min(chunk, pending.Count);
                var bytes = new byte[k * 2];
                for (int i = 0; i < k; i++) { short v = pending[i]; bytes[i * 2] = (byte)(v & 0xff); bytes[i * 2 + 1] = (byte)((v >> 8) & 0xff); }
                pending.RemoveRange(0, k);
                _ = Live.SendAudio(bytes);
            }
        }

        // TTS: PCM16 LE @16 kHz → float queue (odd byte carried to the next chunk).
        void OnAudio(byte[] data)
        {
            int start = 0;
            if (hasLeftover && data.Length > 0)
            {
                play.Enqueue((short)(leftover | (data[0] << 8)) / 32768f);
                start = 1; hasLeftover = false;
            }
            int end = data.Length - ((data.Length - start) % 2);
            for (int i = start; i + 1 < end + 1 && i + 1 < data.Length; i += 2) play.Enqueue((short)(data[i] | (data[i + 1] << 8)) / 32768f);
            if ((data.Length - start) % 2 == 1) { leftover = data[data.Length - 1]; hasLeftover = true; }
            Moments.Agent("speaking", null);
        }

        // Audio thread: linear resample 16 kHz → output rate.
        void OnAudioFilterRead(float[] output, int channels)
        {
            double step = 16000.0 / outRate;
            float peak = 0;
            for (int i = 0; i < output.Length; i += channels)
            {
                if (!haveNext) { if (play.TryDequeue(out var s)) { lastSample = nextSample; nextSample = s; haveNext = true; } else { nextSample = 0; } }
                float v = Mathf.Lerp(lastSample, nextSample, (float)outPhase);
                outPhase += step;
                while (outPhase >= 1)
                {
                    outPhase -= 1; lastSample = nextSample;
                    if (play.TryDequeue(out var s)) nextSample = s; else { nextSample = 0; haveNext = false; }
                }
                for (int c = 0; c < channels; c++) output[i + c] = v;
                peak = Mathf.Max(peak, Mathf.Abs(v));
            }
            OutLevel = peak;
        }

        public static void StopPlayback() { if (I != null) while (I.play.TryDequeue(out _)) { } }
    }
}
