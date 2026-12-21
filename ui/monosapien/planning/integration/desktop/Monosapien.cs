using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

sealed class Monosapien : Form {
    const string origin = "http://127.0.0.1:18765";
    static readonly string root = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, ".."));
    readonly WebView2 view = new WebView2();
    readonly OpeningPanel opening = new OpeningPanel();
    readonly Timer signInTimeout = new Timer { Interval = 25000 };
    readonly MenuStrip navigation = new MenuStrip();
    readonly bool smoke;
    bool busy;
    string phase = "Opening";
    Timer watchdog = new Timer();
    static int result = 1;
    [STAThread] static int Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Monosapien(args.Length == 1 && args[0] == "--smoke"));
        return result;
    }
    ToolStripMenuItem AddLink(string label, string path, Keys key) {
        var item = new ToolStripMenuItem(label);
        item.ShortcutKeys = key;
        item.Click += delegate { Go(origin + path); };
        navigation.Items.Add(item);
        return item;
    }
    Monosapien(bool test) {
        smoke = test;
        Text = "Monosapiens";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        Size = new Size(1360, 890);
        MinimumSize = new Size(390, 540);
        BackColor = Color.FromArgb(10,10,12);
        ForeColor = Color.FromArgb(239,235,225);
        Font = new Font("Segoe UI", 10);
        navigation.Renderer = new DarkRenderer();
        navigation.BackColor = Color.FromArgb(24,24,26);
        navigation.ForeColor = ForeColor;
        navigation.Font = Font;
        navigation.Padding = new Padding(8,4,8,4);
        AddLink("&Overview", "/hud/cockpit/", Keys.Control|Keys.D1);
        AddLink("C&hat", "/hud/cockpit/?open=chat", Keys.Control|Keys.D2);
        AddLink("&Settings", "/hud/cockpit/?open=settings", Keys.Control|Keys.Oemcomma);
        AddLink("&Classic HUD", "/hud/", Keys.Control|Keys.D3);
        var menu = new ToolStripMenuItem("&Windows");
        menu.DropDown.BackColor = navigation.BackColor;
        menu.DropDown.ForeColor = ForeColor;
        foreach(string pair in new string[]{"AI models|models","Paired devices|devices"}) {
            string[] row = pair.Split('|');
            menu.DropDownItems.Add(row[0].Replace("&","&&"),null,delegate { Go(origin+"/hud/cockpit/?open="+row[1]); });
        }
        menu.DropDownItems.Add("Reconnect to this PC",null,async delegate { await Connect(); });
        navigation.Items.Add(menu);
        MainMenuStrip = navigation;
        navigation.Visible = false;
        opening.Dock = DockStyle.Fill;
        opening.Retry.Click += async delegate { await Connect(); };
        signInTimeout.Tick += delegate { ConnectionFailed(); };
        FormClosed += delegate { signInTimeout.Dispose(); };
        view.Dock = DockStyle.Fill;
        view.Visible = false;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view);
        Controls.Add(opening);
        Controls.Add(navigation);
        if (test) {
            Opacity = 0;
            ShowInTaskbar = false;
            watchdog.Interval = 60000;
            watchdog.Tick += delegate { Finish(false); };
            watchdog.Start();
        }
        Shown += async delegate { await Connect(); };
    }

    // Native and self-contained so the launch and recovery controls still
    // render when neither the workspace nor the web runtime is available.
    sealed class OpeningPanel : Panel {
        readonly Bitmap portrait;
        readonly Label brand = new Label(), title = new Label(), detail = new Label();
        public readonly Button Retry = new Button();
        bool failed;
        public OpeningPanel() {
            BackColor = Color.Black;
            ForeColor = Color.FromArgb(241,236,229);
            DoubleBuffered = true;
            ResizeRedraw = true;
            using (var stream = GetType().Assembly.GetManifestResourceStream("F-home.png"))
            using (var image = Image.FromStream(stream)) portrait = new Bitmap(image);
            brand.Text = "M O N O S A P I E N S";
            brand.AccessibleName = "Monosapiens";
            brand.Font = new Font("Segoe UI Semibold",12,GraphicsUnit.Pixel);
            title.Font = new Font("Georgia",30,GraphicsUnit.Pixel);
            detail.Font = new Font("Segoe UI",15,GraphicsUnit.Pixel);
            foreach (var label in new[]{brand,title,detail}) {
                label.TextAlign = ContentAlignment.MiddleCenter;
                label.UseMnemonic = false;
                Controls.Add(label);
            }
            Retry.Text = "Try again";
            Retry.Font = new Font("Segoe UI Semibold",15,GraphicsUnit.Pixel);
            Retry.FlatStyle = FlatStyle.Flat;
            Retry.FlatAppearance.BorderSize = 0;
            Retry.ForeColor = Color.FromArgb(27,23,20);
            Retry.BackColor = ForeColor;
            Retry.FlatAppearance.MouseOverBackColor = Color.FromArgb(233,208,174);
            Retry.Cursor = Cursors.Hand;
            Retry.Size = new Size(164,44);
            using (var path = new GraphicsPath()) {
                path.AddArc(0,0,44,44,90,180);
                path.AddArc(120,0,44,44,-90,180);
                path.CloseFigure();
                Retry.Region = new Region(path);
            }
            Controls.Add(Retry);
            ShowStatus("Starting on this PC…",false);
        }
        public void ShowStatus(string status, bool error) {
            failed = error;
            title.Text = error ? "Let’s reconnect." : "Opening your day.";
            detail.Text = status;
            detail.ForeColor = error ? ForeColor : Color.FromArgb(223,192,154);
            Retry.Visible = error;
            PerformLayout();
            Invalidate();
        }
        int PortraitHeight {
            get { return Math.Max(0, Math.Min(Math.Min(Height-(failed?263:198),Width),510)); }
        }
        protected override void OnLayout(LayoutEventArgs e) {
            base.OnLayout(e);
            int top = Math.Max(8,(Height-PortraitHeight-(failed?210:146))/2);
            brand.SetBounds(Width/2-53,top,151,34);
            int y = top+34+PortraitHeight;
            title.SetBounds(0,y,Width,46);
            detail.SetBounds(12,y+48,Math.Max(0,Width-24),failed?54:26);
            Retry.Location = new Point((Width-Retry.Width)/2,y+116);
        }
        protected override void OnPaint(PaintEventArgs e) {
            base.OnPaint(e);
            var g = e.Graphics;
            g.SmoothingMode = SmoothingMode.AntiAlias;
            var state = g.Save();
            g.TranslateTransform(brand.Left-17,brand.Top+17);
            using (var pen = new Pen(Color.FromArgb(230,219,203),.8f)) {
                for (int n=0;n<12;n++) {
                    g.DrawEllipse(pen,-7,-15,14,30);
                    g.RotateTransform(15);
                }
            }
            g.Restore(state);
            int h = PortraitHeight;
            if (h>0) {
                float w = h*(float)portrait.Width/portrait.Height;
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.DrawImage(portrait,(Width-w)/2,brand.Bottom,w,h);
            }
        }
        protected override void Dispose(bool disposing) {
            if (disposing && portrait!=null) portrait.Dispose();
            base.Dispose(disposing);
        }
    }

    void ConnectionFailed(Exception error = null) {
        if (IsDisposed || Disposing) return;
        signInTimeout.Stop();
        busy = false;
        view.Visible = false;
        opening.ShowStatus(phase=="WebView2"
            ? "Windows couldn’t open the app window.\nCheck Microsoft Edge WebView2, then try again."
            : "Your workspace didn’t open on this PC.\nIf this continues, reopen Monosapiens.",true);
        opening.Visible = true;
        AcceptButton = opening.Retry;
        opening.Retry.Focus();
        if (error!=null) phase += " "+error.GetType().Name+" "+error.HResult;
        Finish(false);
    }
    sealed class DarkRenderer : ToolStripProfessionalRenderer {
        protected override void OnRenderMenuItemBackground(ToolStripItemRenderEventArgs e) {
            using (var brush = new SolidBrush(e.Item.Selected ? Color.FromArgb(62,57,49) : Color.FromArgb(24,24,26)))
                e.Graphics.FillRectangle(brush, new Rectangle(Point.Empty,e.Item.Size));
        }
        protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e) {
            e.TextColor = Color.FromArgb(239,235,225);
            base.OnRenderItemText(e);
        }
        protected override void OnRenderImageMargin(ToolStripRenderEventArgs e) { }
    }
    void Finish(bool ok) {
        if (!smoke || IsDisposed) return;
        watchdog.Stop();
        result = ok ? 0 : 1;
        File.WriteAllText(Path.Combine(root,"Desktop", "smoke.txt"), ok ? "PASS desktop sign-in, and cockpit" : "Failed: "+phase);
        Close();
    }
    static bool Local(string uri) {
        return uri != null && uri.StartsWith(origin + "/", StringComparison.Ordinal);
    }
    void Go(string location) {
        if (view.CoreWebView2 != null && !busy && Local(location)) view.CoreWebView2.Navigate(location);
    }
    void External(string location) {
        Uri uri;
        if (!Uri.TryCreate(location, UriKind.Absolute, out uri) || !String.IsNullOrEmpty(uri.UserInfo)) return;
        bool dashboard = uri.Scheme=="http" && uri.Host=="127.0.0.1" && uri.Port==18766;
        if (!dashboard && (uri.Scheme!="https" || uri.IsLoopback || smoke ||
            MessageBox.Show(this,"Open "+uri.Host+" in your browser?",Text,MessageBoxButtons.YesNo)!=DialogResult.Yes)) return;
        try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri){UseShellExecute=true}); } catch { }
    }
    static string Ticket() {
        string script = File.ReadAllText(Path.Combine(root, "Desktop", "bridge.txt")).Trim();
        if (!File.Exists(script) || Path.GetFileName(script)!="desktop_bridge.py" || script.Contains("\"")) throw new IOException();
        var start = new ProcessStartInfo(Path.Combine(root,"venv","Scripts","python.exe"),
                   "-I -B -X utf8 \""+script+"\" --launch") {
            UseShellExecute=false, CreateNoWindow=true, WorkingDirectory=root, RedirectStandardOutput=true, RedirectStandardError=true
        };
        using (var process = Process.Start(start)) {
            process.BeginErrorReadLine();
            string address = process.StandardOutput.ReadToEnd().Trim();
            process.WaitForExit();
            if (process.ExitCode!=0 || !Regex.IsMatch(address, @"^http://127\.0\.0\.1:18765/_open#[a-zA-Z0-9._-]{40,200}$"))
                throw new IOException();
            return address;
        }
    }
    async Task Connect() {
        if (busy) return;
        busy = true;
        AcceptButton = null;
        navigation.Visible = false;
        view.Visible = false;
        opening.ShowStatus("Starting on this PC…",false);
        opening.Visible = true;
        try {
            if (view.CoreWebView2==null) {
                phase = "WebView2";
                var env = await CoreWebView2Environment.CreateAsync(null,Path.Combine(root,smoke?"DesktopTestProfile":"DesktopProfile"));
                await view.EnsureCoreWebView2Async(env);
                var core = view.CoreWebView2;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreHostObjectsAllowed = false;
                core.Settings.IsWebMessageEnabled = false;
                core.Settings.IsPasswordAutosaveEnabled = false;
                core.Settings.IsGeneralAutofillEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.NavigationStarting += (sender, e) => {
                    if (Local(e.Uri)) return;
                    e.Cancel = true;
                    if (e.IsUserInitiated || e.Uri.StartsWith("http://127.0.0.1:18766/")) External(e.Uri);
                };
                core.NewWindowRequested += (sender,e) => {
                    e.Handled = true;
                    if (!e.IsUserInitiated) return;
                    if (Local(e.Uri)) Go(e.Uri); else External(e.Uri);
                };
                core.PermissionRequested += (sender,e) => {
                    if (!Local(e.Uri) || smoke) e.State = CoreWebView2PermissionState.Deny;
                    else if (e.PermissionKind==CoreWebView2PermissionKind.Microphone ||
                             e.PermissionKind==CoreWebView2PermissionKind.Notifications ||
                             e.PermissionKind==CoreWebView2PermissionKind.Camera) {
                        e.State = MessageBox.Show(this,"Allow Monosapiens to use "+e.PermissionKind.ToString().ToLower()+" on this PC?",
                          Text,MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes ?
                          CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
                    }
                };
                core.NavigationCompleted += async (sender,e) => {
                    if (signInTimeout.Enabled) {
                        if ((!e.IsSuccess && e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled)
                            || e.HttpStatusCode>=400) {
                            ConnectionFailed();
                            return;
                        }
                        if (e.IsSuccess && core.Source.StartsWith(origin+"/hud/cockpit/")) {
                            signInTimeout.Stop();
                            busy = false;
                            opening.Visible = false;
                            navigation.Visible = true;
                            view.Visible = true;
                            view.Focus();
                        }
                    }
                    if (!smoke || !core.Source.StartsWith(origin+"/hud/cockpit/")) return;
                    phase = "Cockpit";
                    try {
                        for(int i=0;i<40;i++) {
                            if (await core.ExecuteScriptAsync("Boolean(document.querySelector('#dialog') && document.body.innerText.length>10)")=="true") {
                                phase = "Session";
                                await core.ExecuteScriptAsync("fetch('/api/life').then(r=>document.title=r.ok?'Ready':'Locked')");
                                for(int j=0;j<40;j++) {
                                    await Task.Delay(250);
                                    if (core.DocumentTitle=="Ready") {
                                        await core.ExecuteScriptAsync("fetch('/_signout',{method:'POST'})");
                                        await Task.Delay(300);
                                        Finish(true); return;
                                    }
                                }
                                break;
                            }
                            await Task.Delay(250);
                        }
                    } catch { }
                    Finish(false);
                };
            }
            phase = "Local launcher";
            string ticket = await Task.Run((Func<string>)Ticket);
            if (IsDisposed) return;
            phase = "Signing in";
            opening.ShowStatus("Signing in on this PC…",false);
            signInTimeout.Start();
            view.CoreWebView2.Navigate(ticket);
        } catch (Exception e) {
            ConnectionFailed(e);
        }
    }
}
