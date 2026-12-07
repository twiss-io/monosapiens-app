// The /ws connection: live events from the server (XP changes, Monosapiens opening a view, voice transcripts,
// agent status, approvals) and the voice audio both ways. Reconnects by itself. All events are raised on the
// Unity main thread (queued here, drained by App.Update).
using System;
using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace Monosapiens
{
    public static class Live
    {
        public static event Action<JObject> Message;      // any JSON event; check ["type"]
        public static event Action<byte[]> Audio;         // 16 kHz PCM16 mono TTS chunks
        public static event Action<bool> ConnectedChanged;
        public static bool Connected { get; private set; }

        static ClientWebSocket ws;
        static CancellationTokenSource cts;
        static readonly ConcurrentQueue<Action> main = new();
        static readonly SemaphoreSlim sendLock = new(1, 1);

        public static void Start()
        {
            Stop();
            cts = new CancellationTokenSource();
            _ = Loop(cts.Token);
        }

        public static void Stop()
        {
            try { cts?.Cancel(); } catch { }
            try { ws?.Abort(); } catch { }
            ws = null;
        }

        /// <summary>Call every frame from the main thread.</summary>
        public static void Pump()
        {
            while (main.TryDequeue(out var a))
                try { a(); } catch (Exception e) { Debug.LogException(e); }
        }

        static async Task Loop(CancellationToken ct)
        {
            while (!ct.IsCancellationRequested)
            {
                try
                {
                    if (!Api.SafeServer(Api.Server)) { await Task.Delay(5000, ct); continue; }   // never send the code in cleartext off this Mac
                    ws = new ClientWebSocket();
                    var url = Api.Server.Replace("https://", "wss://").Replace("http://", "ws://") + "/ws";
                    if (Api.Token != "") url += "?token=" + Uri.EscapeDataString(Api.Token);
                    await ws.ConnectAsync(new Uri(url), ct);
                    SetConnected(true);
                    var buf = new byte[1 << 16];
                    var acc = new System.IO.MemoryStream();
                    while (ws.State == WebSocketState.Open && !ct.IsCancellationRequested)
                    {
                        var r = await ws.ReceiveAsync(new ArraySegment<byte>(buf), ct);
                        if (r.MessageType == WebSocketMessageType.Close) break;
                        acc.Write(buf, 0, r.Count);
                        if (!r.EndOfMessage) continue;
                        var bytes = acc.ToArray(); acc.SetLength(0);
                        if (r.MessageType == WebSocketMessageType.Binary) main.Enqueue(() => Audio?.Invoke(bytes));
                        else
                        {
                            JObject o = null;
                            try { o = Api.ParseJson(Encoding.UTF8.GetString(bytes)) as JObject; } catch { }
                            if (o != null) main.Enqueue(() => Message?.Invoke(o));
                        }
                    }
                }
                catch (Exception e) when (!(e is OperationCanceledException)) { }
                catch (OperationCanceledException) { break; }
                SetConnected(false);
                try { await Task.Delay(3000, ct); } catch { break; }
            }
        }

        static void SetConnected(bool on)
        {
            if (Connected == on) return;
            Connected = on;
            main.Enqueue(() => ConnectedChanged?.Invoke(on));
        }

        public static async Task Send(JObject msg) => await SendRaw(Encoding.UTF8.GetBytes(msg.ToString(Newtonsoft.Json.Formatting.None)), WebSocketMessageType.Text);
        public static async Task SendAudio(byte[] pcm) => await SendRaw(pcm, WebSocketMessageType.Binary);

        static async Task SendRaw(byte[] data, WebSocketMessageType type)
        {
            var s = ws;
            if (s == null || s.State != WebSocketState.Open) return;
            await sendLock.WaitAsync();
            try { await s.SendAsync(new ArraySegment<byte>(data), type, true, CancellationToken.None); }
            catch { }
            finally { sendLock.Release(); }
        }
    }
}
