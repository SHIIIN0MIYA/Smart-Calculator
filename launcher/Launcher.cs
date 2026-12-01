using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows.Forms;
using Microsoft.Win32;

class Launcher
{
    private const string EmbeddedHtmlResource = "AdvCalc.AppHtml";

    private static string ResolveHtmlPath()
    {
        string baseDir = AppDomain.CurrentDomain.BaseDirectory;
        string localHtml = Path.Combine(baseDir, "高级计算器.html");
        if (File.Exists(localHtml))
        {
            return localHtml;
        }

        // Extract embedded HTML resource into %LocalAppData%\AdvCalculatorApp\ so the .exe works completely standalone
        Assembly asm = Assembly.GetExecutingAssembly();
        using (Stream stream = asm.GetManifestResourceStream(EmbeddedHtmlResource))
        {
            if (stream == null)
            {
                return null;
            }

            byte[] bytes;
            using (MemoryStream ms = new MemoryStream())
            {
                stream.CopyTo(ms);
                bytes = ms.ToArray();
            }

            string appDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "AdvCalculatorApp"
            );
            Directory.CreateDirectory(appDir);
            string extractedPath = Path.Combine(appDir, "高级计算器.html");

            bool needsWrite = !File.Exists(extractedPath);
            if (!needsWrite)
            {
                try
                {
                    byte[] existing = File.ReadAllBytes(extractedPath);
                    if (existing.Length != bytes.Length)
                    {
                        needsWrite = true;
                    }
                    else
                    {
                        using (SHA256 sha = SHA256.Create())
                        {
                            string h1 = BitConverter.ToString(sha.ComputeHash(existing));
                            string h2 = BitConverter.ToString(sha.ComputeHash(bytes));
                            if (h1 != h2) needsWrite = true;
                        }
                    }
                }
                catch
                {
                    needsWrite = true;
                }
            }

            if (needsWrite)
            {
                File.WriteAllBytes(extractedPath, bytes);
            }
            return extractedPath;
        }
    }

    private static string LookupAppPathRegistry(string exeName)
    {
        string subKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + exeName;
        RegistryKey[] roots = new RegistryKey[] { Registry.CurrentUser, Registry.LocalMachine };
        foreach (RegistryKey root in roots)
        {
            try
            {
                using (RegistryKey key = root.OpenSubKey(subKey))
                {
                    if (key != null)
                    {
                        object val = key.GetValue("");
                        if (val != null)
                        {
                            string p = val.ToString().Trim().Trim('"');
                            if (File.Exists(p)) return p;
                        }
                    }
                }
            }
            catch
            {
            }
        }
        return null;
    }

    private static string FindChromiumBrowser()
    {
        string[] candidates = new string[]
        {
            @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            @"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            @"C:\Program Files\Google\Chrome\Application\chrome.exe",
            @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Google\Chrome\Application\chrome.exe"),
            LookupAppPathRegistry("msedge.exe"),
            LookupAppPathRegistry("chrome.exe")
        };

        foreach (string browser in candidates)
        {
            if (!string.IsNullOrEmpty(browser) && File.Exists(browser))
            {
                return browser;
            }
        }
        return null;
    }

    [STAThread]
    static void Main()
    {
        try
        {
            string htmlPath = ResolveHtmlPath();
            if (string.IsNullOrEmpty(htmlPath) || !File.Exists(htmlPath))
            {
                MessageBox.Show("未找到可用的 高级计算器.html 资源文件。", "高级计算器", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            string uri = new Uri(htmlPath).AbsoluteUri;
            string browser = FindChromiumBrowser();
            if (!string.IsNullOrEmpty(browser))
            {
                string profileDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "AdvCalculatorAppProfile"
                );
                ProcessStartInfo psi = new ProcessStartInfo
                {
                    FileName = browser,
                    Arguments = string.Format("--app=\"{0}\" --window-size=462,882 --user-data-dir=\"{1}\"", uri, profileDir),
                    UseShellExecute = false
                };
                Process.Start(psi);
                return;
            }

            // Fallback: open in default browser
            Process.Start(new ProcessStartInfo { FileName = htmlPath, UseShellExecute = true });
        }
        catch (Exception ex)
        {
            MessageBox.Show("启动失败：" + ex.Message, "高级计算器", MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }
}
