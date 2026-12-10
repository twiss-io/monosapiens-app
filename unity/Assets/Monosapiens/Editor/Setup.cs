// Creates everything the app needs that must be an asset (so builds include it), and builds the Mac app.
//   Unity -batchmode -quit -projectPath unity -executeMethod Monosapiens.EditorTools.Setup.Run
//   Unity -batchmode -quit -projectPath unity -executeMethod Monosapiens.EditorTools.Setup.BuildMac
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.UIElements;

namespace Monosapiens.EditorTools
{
    public static class Setup
    {
        const string Res = "Assets/Monosapiens/Resources";
        const string ScenePath = "Assets/Scenes/Main.unity";

        [MenuItem("Monosapiens/Set up project")]
        public static void Run()
        {
            Directory.CreateDirectory(Res + "/Materials");

            // Theme style sheet (default runtime controls) + panel settings at the v0 reference size.
            var tss = Res + "/Runtime.tss";
            if (!File.Exists(tss)) { File.WriteAllText(tss, "@import url(\"unity-theme://default\");\n"); AssetDatabase.ImportAsset(tss); }
            var psPath = Res + "/PanelSettings.asset";
            var ps = AssetDatabase.LoadAssetAtPath<PanelSettings>(psPath);
            if (ps == null) { ps = ScriptableObject.CreateInstance<PanelSettings>(); AssetDatabase.CreateAsset(ps, psPath); }
            ps.themeStyleSheet = AssetDatabase.LoadAssetAtPath<ThemeStyleSheet>(tss);
            ps.scaleMode = PanelScaleMode.ScaleWithScreenSize;
            ps.referenceResolution = new Vector2Int(1672, 941);
            ps.screenMatchMode = PanelScreenMatchMode.Expand;   // the whole 1672-wide frame always fits (Shrink cropped its sides on 16:10 Mac screens)
            ps.clearColor = false;
            EditorUtility.SetDirty(ps);

            // Additive glow material (URP Particles/Unlit), referenced so the shader ships in the build.
            var matPath = Res + "/Materials/Additive.mat";
            var mat = AssetDatabase.LoadAssetAtPath<Material>(matPath);
            var sh = Shader.Find("Universal Render Pipeline/Particles/Unlit");
            if (mat == null) { mat = new Material(sh); AssetDatabase.CreateAsset(mat, matPath); }
            mat.shader = sh;
            mat.SetFloat("_Surface", 1); mat.SetFloat("_Blend", 2);
            mat.SetFloat("_SrcBlend", (float)BlendMode.SrcAlpha); mat.SetFloat("_DstBlend", (float)BlendMode.One);
            mat.SetFloat("_ZWrite", 0); mat.SetFloat("_Cull", 0);
            mat.SetOverrideTag("RenderType", "Transparent");
            mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            mat.renderQueue = (int)RenderQueue.Transparent;
            EditorUtility.SetDirty(mat);

            // Bloom profile.
            var volPath = Res + "/Bloom.asset";
            var prof = AssetDatabase.LoadAssetAtPath<VolumeProfile>(volPath);
            if (prof == null) { prof = ScriptableObject.CreateInstance<VolumeProfile>(); AssetDatabase.CreateAsset(prof, volPath); }
            if (!prof.TryGet<Bloom>(out var bloom)) { bloom = prof.Add<Bloom>(true); AssetDatabase.AddObjectToAsset(bloom, prof); }
            bloom.active = true;
            bloom.intensity.Override(1.4f); bloom.threshold.Override(0.55f); bloom.scatter.Override(0.75f);
            if (!prof.TryGet<Tonemapping>(out var tm)) { tm = prof.Add<Tonemapping>(true); AssetDatabase.AddObjectToAsset(tm, prof); }
            tm.mode.Override(TonemappingMode.Neutral);
            EditorUtility.SetDirty(prof);
            AssetDatabase.SaveAssets();

            // Scene: camera (post-processing on), global volume, the app.
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            var camGo = new GameObject("Main Camera") { tag = "MainCamera" };
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = new Color(0.11f, 0.075f, 0.13f);
            camGo.AddComponent<AudioListener>();
            var cd = camGo.AddComponent<UniversalAdditionalCameraData>();
            cd.renderPostProcessing = true; cd.antialiasing = AntialiasingMode.FastApproximateAntialiasing;
            var volGo = new GameObject("Bloom");
            var vol = volGo.AddComponent<Volume>(); vol.isGlobal = true; vol.sharedProfile = prof;
            var app = new GameObject("App");
            var doc = app.AddComponent<UIDocument>(); doc.panelSettings = ps;
            app.AddComponent<App>();
            Directory.CreateDirectory("Assets/Scenes");
            EditorSceneManager.SaveScene(scene, ScenePath);
            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(ScenePath, true) };

            // Player.
            PlayerSettings.productName = "Monosapiens";
            PlayerSettings.companyName = "Twiss";
            PlayerSettings.SetApplicationIdentifier(UnityEditor.Build.NamedBuildTarget.Standalone, "io.twiss.monosapiens");
            PlayerSettings.defaultScreenWidth = 1672; PlayerSettings.defaultScreenHeight = 941;
            PlayerSettings.fullScreenMode = FullScreenMode.Windowed;
            PlayerSettings.resizableWindow = true;
            PlayerSettings.runInBackground = true;
            PlayerSettings.insecureHttpOption = InsecureHttpOption.AlwaysAllowed;   // the local server is http://localhost
            PlayerSettings.colorSpace = ColorSpace.Linear;
            PlayerSettings.macOS.buildNumber = "1";
            // macOS asks for the mic the first time you talk to Monosapiens (push-to-talk).
            var so = new SerializedObject(AssetDatabase.LoadAllAssetsAtPath("ProjectSettings/ProjectSettings.asset")[0]);
            var mic = so.FindProperty("microphoneUsageDescription");
            if (mic != null) { mic.stringValue = "Monosapiens listens when you hold Space or tap the core, so you can talk to it."; so.ApplyModifiedPropertiesWithoutUndo(); }
            PlayerSettings.bundleVersion = "1.0.0";
            var icon = AssetDatabase.LoadAssetAtPath<Texture2D>(Res + "/avatar.jpg");
            if (icon != null) PlayerSettings.SetIcons(UnityEditor.Build.NamedBuildTarget.Unknown, new[] { icon }, IconKind.Any);
            AssetDatabase.SaveAssets();
            Debug.Log("[Setup] done");
        }

        [MenuItem("Monosapiens/Build Mac app")]
        public static void BuildMac()
        {
            var opts = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = "Builds/Monosapiens.app",
                target = BuildTarget.StandaloneOSX,
                options = BuildOptions.None,
            };
            var report = BuildPipeline.BuildPlayer(opts);
            Debug.Log($"[Build] {report.summary.result} {report.summary.totalErrors} errors, {report.summary.totalSize / 1048576} MB");
            if (report.summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded) EditorApplication.Exit(1);
        }
    }
}
