// Puts a folder on the PATH of whoever uses this computer, or takes it off again. Only the installer runs it:
//
//     on-path.exe add FOLDER
//     on-path.exe remove FOLDER
//
// With `add` it prints where another program of the same name is. The installer's own tools cut a long PATH, and Windows'
// `setx` too.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using Microsoft.Win32;

static class OnPath {
  const string Name = "Path";
  static readonly IntPtr Everybody = new IntPtr(0xffff);
  const int Changed = 0x1a; // WM_SETTINGCHANGE
  const int IfNotHung = 2;
  const int Patience = 1000;

  [DllImport("user32", CharSet = CharSet.Unicode)]
  static extern IntPtr SendMessageTimeoutW(IntPtr to, int message, IntPtr first, string second, int flags, int time, out IntPtr answer);

  static string Plain(string folder) {
    return Environment.ExpandEnvironmentVariables(folder.Trim().Trim('"')).TrimEnd('\\', '/');
  }

  static bool IsSame(string one, string other) {
    return string.Equals(Plain(one), Plain(other), StringComparison.OrdinalIgnoreCase);
  }

  // Every other folder stays as it is written, also an empty one. It comes first, since it only holds `glop`.
  public static string With(string path, string folder) {
    if (path.Split(';').Any(one => IsSame(one, folder))) return path;
    return path == "" ? folder : folder + ";" + path;
  }

  public static string Without(string path, string folder) {
    return string.Join(";", path.Split(';').Where(one => !IsSame(one, folder)));
  }

  // `user` is the key with what somebody has set for themselves
  public static bool Change(RegistryKey user, Func<string, string> change) {
    string before = (string)user.GetValue(Name, "", RegistryValueOptions.DoNotExpandEnvironmentNames);
    string after = change(before);
    if (after == before) return false;
    // Other folders can name something like %USERPROFILE%, which only counts in this kind
    user.SetValue(Name, after, RegistryValueKind.ExpandString);
    return true;
  }

  public static IEnumerable<string> Others(IEnumerable<string> paths, string folder) {
    return from path in paths
      from one in path.Split(';')
      where one.Trim() != "" && !IsSame(one, folder)
      from ending in new[] { ".exe", ".cmd", ".bat", ".ps1", "" }
      let file = Plain(one) + "\\glop" + ending
      where File.Exists(file)
      select file;
  }

  static int Main(string[] words) {
    if (words.Length != 2 || (words[0] != "add" && words[0] != "remove")) return 1;
    string folder = words[1];
    bool adds = words[0] == "add";
    using (RegistryKey user = Registry.CurrentUser.CreateSubKey("Environment")) {
      if (Change(user, path => adds ? With(path, folder) : Without(path, folder))) {
        IntPtr answer; // or only a new session of Windows knows
        SendMessageTimeoutW(Everybody, Changed, IntPtr.Zero, "Environment", IfNotHung, Patience, out answer);
      }
    }
    if (!adds) return 0;
    var paths = new[] { EnvironmentVariableTarget.Machine, EnvironmentVariableTarget.User }
      .Select(whose => Environment.GetEnvironmentVariable(Name, whose) ?? "");
    string other = Others(paths, folder).FirstOrDefault();
    if (other != null) Console.Write(other);
    return 0;
  }
}
