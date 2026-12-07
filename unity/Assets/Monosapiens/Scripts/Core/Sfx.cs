// Game sound effects, synthesised at startup (no audio files): soft UI tick, XP chime, level-up fanfare,
// achievement sparkle, connection, reply ping, alert. Quiet by default; muted in Settings.
using System.Collections.Generic;
using UnityEngine;

namespace Monosapiens
{
    public static class Sfx
    {
        static AudioSource src;
        static readonly Dictionary<string, AudioClip> clips = new();
        public static bool Muted { get => PlayerPrefs.GetInt("ms.mute", 0) == 1; set { PlayerPrefs.SetInt("ms.mute", value ? 1 : 0); PlayerPrefs.Save(); } }

        public static void Init(GameObject host)
        {
            src = host.AddComponent<AudioSource>();
            src.playOnAwake = false; src.spatialBlend = 0; src.volume = .35f;
            int sr = AudioSettings.outputSampleRate;
            clips["tick"] = Tone(sr, new[] { (1320f, 0f, .045f) }, .5f);
            clips["xp"] = Tone(sr, new[] { (880f, 0f, .09f), (1320f, .07f, .14f) }, .6f);
            clips["reply"] = Tone(sr, new[] { (988f, 0f, .12f), (1480f, .09f, .18f) }, .35f);
            clips["connect"] = Tone(sr, new[] { (660f, 0f, .16f), (880f, .1f, .16f), (1320f, .2f, .28f) }, .55f);
            clips["alert"] = Tone(sr, new[] { (740f, 0f, .14f), (740f, .2f, .14f) }, .5f);
            clips["achievement"] = Tone(sr, new[] { (784f, 0f, .14f), (988f, .1f, .14f), (1175f, .2f, .14f), (1568f, .3f, .5f) }, .6f);
            clips["levelup"] = Tone(sr, new[] { (523f, 0f, .16f), (659f, .12f, .16f), (784f, .24f, .16f), (1047f, .36f, .7f), (1568f, .36f, .7f) }, .65f);
        }

        public static void Play(string name)
        {
            if (src == null || Muted || !clips.TryGetValue(name, out var c)) return;
            src.PlayOneShot(c);
        }

        // Bell-ish notes: sine + soft octave, fast attack, exponential decay. (freq, start s, length s)
        static AudioClip Tone(int sr, (float f, float start, float len)[] notes, float gain)
        {
            float total = 0; foreach (var n in notes) total = Mathf.Max(total, n.start + n.len + .05f);
            int len = (int)(total * sr);
            var data = new float[len];
            foreach (var (f, st, l) in notes)
            {
                int s0 = (int)(st * sr), n = (int)(l * sr);
                for (int i = 0; i < n && s0 + i < len; i++)
                {
                    float t = i / (float)sr;
                    float env = Mathf.Min(1, t / .006f) * Mathf.Exp(-t * 5.5f / l);
                    data[s0 + i] += (Mathf.Sin(2 * Mathf.PI * f * t) * .8f + Mathf.Sin(4 * Mathf.PI * f * t) * .2f) * env * gain;
                }
            }
            var clip = AudioClip.Create("sfx", len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }
    }
}
