using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

class Launcher
{
    [STAThread]
    static void Main()
    {
        try
        {
            string baseDir = AppDomain.CurrentDomain.BaseDirectory;
            string htmlPath = Path.Combine(baseDir, "高级计算器.html");
            if (!File.Exists(htmlPath))
            {
                MessageBox.Show("未找到同目录下的 高级计算器.html 文件。", "高级计算器", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }

            string uri = new Uri(htmlPath).AbsoluteUri;
            string[] browsers = new string[]
            {
                @"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
                @"C:\Program Files\Google\Chrome\Application\chrome.exe",
                @"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
            };

            foreach (string browser in browsers)
            {
                if (File.Exists(browser))
                {
                    string profileDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AdvCalculatorAppProfile");
                    ProcessStartInfo psi = new ProcessStartInfo
                    {
                        FileName = browser,
                        Arguments = string.Format("--app=\"{0}\" --window-size=462,882 --user-data-dir=\"{1}\"", uri, profileDir),
                        UseShellExecute = false
                    };
                    Process.Start(psi);
                    return;
                }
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
