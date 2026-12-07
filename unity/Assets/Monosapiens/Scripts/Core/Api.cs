// HTTP client for the Monosapiens server (the same endpoints the web HUD uses).
// Mirrors the web MS.api: every call resolves to {ok, data, message, conflict}; it never throws.
using System;
using System.Text;
using System.Threading.Tasks;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Networking;

namespace Monosapiens
{
    public class ApiResult
    {
        public bool ok;
        public JToken data;      // the whole JSON body (like r.data on the web)
        public string message;   // a human sentence when ok is false
        public bool conflict;    // 409: someone else changed it first
        public long status;
        public JToken this[string key] => data?[key];
    }

    public static class Api
    {
        public static string Server
        {
            get => PlayerPrefs.GetString("ms.server", "http://localhost:8765");
            set { PlayerPrefs.SetString("ms.server", value.TrimEnd('/')); PlayerPrefs.Save(); }
        }

        public static string Token
        {
            get => PlayerPrefs.GetString("ms.token", "");
            set { PlayerPrefs.SetString("ms.token", value.Trim()); PlayerPrefs.Save(); }
        }

        public static event Action Unauthorized;          // 401: ask for the HUD code again
        public static event Action<string> Conflicted;    // 409: show a toast

        /// <summary>The HUD code may only travel in cleartext to this Mac itself; any other server must be https.</summary>
        public static bool SafeServer(string server)
        {
            if (!Uri.TryCreate(server, UriKind.Absolute, out var u)) return false;
            if (u.Scheme == "https") return true;
            if (u.Scheme != "http") return false;
            var h = u.Host.Trim('[', ']').ToLowerInvariant();
            return h == "localhost" || h == "127.0.0.1" || h == "::1";
        }

        public static Task<ApiResult> Get(string path) => Call("GET", path);
        public static Task<ApiResult> Post(string path, object body = null) => Call("POST", path, body ?? new JObject());
        public static Task<ApiResult> Put(string path, object body) => Call("PUT", path, body);
        public static Task<ApiResult> Patch(string path, object body) => Call("PATCH", path, body);
        public static Task<ApiResult> Delete(string path, object body = null) => Call("DELETE", path, body);

        public static string Q(string s) => Uri.EscapeDataString(s ?? "");

        /// <summary>Parse JSON keeping dates as the server's ISO strings (Newtonsoft would turn them into DateTime).</summary>
        public static JToken ParseJson(string text)
        {
            using var r = new JsonTextReader(new System.IO.StringReader(text)) { DateParseHandling = DateParseHandling.None };
            return JToken.ReadFrom(r);
        }

        public static async Task<ApiResult> Call(string method, string path, object body = null, byte[] raw = null, string rawType = null)
        {
            var res = new ApiResult();
            if (method != "GET" && path.Contains("/demo-"))
            {
                res.message = "That's demo data. Switch off demo data in Settings to work with your own.";
                return res;
            }
            if (!SafeServer(Server))
            {
                res.message = "A remote Monosapiens server must use https:// (only this Mac may use http).";
                return res;
            }
            try
            {
                using var req = new UnityWebRequest(Server + path, method) { downloadHandler = new DownloadHandlerBuffer(), timeout = 180 };
                if (raw != null)
                {
                    req.uploadHandler = new UploadHandlerRaw(raw);
                    req.SetRequestHeader("Content-Type", rawType ?? "application/octet-stream");
                }
                else if (body != null)
                {
                    var json = body is JToken t ? t.ToString(Formatting.None) : JsonConvert.SerializeObject(body);
                    req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(json));
                    req.SetRequestHeader("Content-Type", "application/json");
                }
                if (Token != "") req.SetRequestHeader("x-jarvis-token", Token);
                await req.SendWebRequest();

                res.status = req.responseCode;
                var text = req.downloadHandler?.text ?? "";
                try { res.data = string.IsNullOrWhiteSpace(text) ? new JObject() : ParseJson(text); }
                catch { res.data = new JObject { ["message"] = text }; }

                bool httpOk = req.result == UnityWebRequest.Result.Success && res.status < 400;
                bool bodyOk = !(res.data is JObject o && o.TryGetValue("ok", out var okTok) && okTok.Type == JTokenType.Boolean && !(bool)okTok);
                res.ok = httpOk && bodyOk;
                if (!res.ok)
                {
                    res.message = (res.data as JObject)?["message"]?.ToString()
                                  ?? (res.status == 0 ? "Monosapiens isn't reachable. Is the voice server running?" : $"Error {res.status}");
                    if (res.status == 0) res.message = "Monosapiens isn't reachable. Is the voice server running?";
                    if (res.status == 401) { res.message = "Enter your HUD code to continue."; Unauthorized?.Invoke(); }
                    if (res.status == 409)
                    {
                        res.conflict = true;
                        // version conflicts only (other 409s, e.g. "sign in first", are shown by the page itself)
                        if ((res.message ?? "").IndexOf("Sign in", StringComparison.OrdinalIgnoreCase) < 0)
                            Conflicted?.Invoke(res.message ?? "That changed somewhere else. Reloaded the latest.");
                    }
                }
            }
            catch (Exception e)
            {
                res.ok = false;
                res.message = "Monosapiens isn't reachable. Is the voice server running?";
                Debug.LogWarning($"[Api] {method} {path}: {e.Message}");
            }
            if (method == "GET")
            {
                var mock = Demo.Fill(path, res);
                if (mock != null) { res.data = mock; res.ok = true; res.message = null; res.status = 200; }
            }
            return res;
        }
    }
}
