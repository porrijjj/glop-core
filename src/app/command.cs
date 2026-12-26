// The `glop` command of an installed glop on Windows. It starts the one in the app with what somebody typed, as it is: a
// script would cut a text at its first line break. It has only what every Windows can compile.
using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;

static class Command {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Start {
    public int Size;
    public string Reserved, Desktop, Title;
    public int X, Y, Width, Height, Columns, Rows, Fill, Flags;
    public short Show, More;
    public IntPtr MoreAt, Input, Output, Error;
  }

  [StructLayout(LayoutKind.Sequential)]
  struct Started {
    public IntPtr Process, Thread;
    public int Id, ThreadId;
  }

  const int UseThese = 0x100;
  const int Forever = -1;

  [DllImport("kernel32", CharSet = CharSet.Unicode)]
  static extern IntPtr GetCommandLineW();

  [DllImport("kernel32", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CreateProcessW(string program, StringBuilder line, IntPtr process, IntPtr thread, bool inherits,
    int flags, IntPtr environment, string folder, ref Start start, out Started started);

  [DllImport("kernel32")]
  static extern IntPtr GetStdHandle(int which);

  [DllImport("kernel32")]
  static extern int WaitForSingleObject(IntPtr one, int time);

  [DllImport("kernel32")]
  static extern bool GetExitCodeProcess(IntPtr one, out int code);

  // Everything after the name of this program, untouched
  static string Typed() {
    string line = Marshal.PtrToStringUni(GetCommandLineW());
    bool quoted = false;
    int at = 0;
    for (; at < line.Length && (quoted || !char.IsWhiteSpace(line[at])); at++)
      if (line[at] == '"') quoted = !quoted;
    return line.Substring(at);
  }

  static int Main() {
    string app = Path.GetDirectoryName(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location));
    string program = Path.Combine(app, "glop.exe");
    string script = Path.Combine(app, @"resources\app\command\glop.mjs");
    Environment.SetEnvironmentVariable("ELECTRON_RUN_AS_NODE", "1");
    Console.CancelKeyPress += (_, press) => press.Cancel = true; // the other one hears it too, and ends by itself
    Start start = new Start {
      Flags = UseThese, Input = GetStdHandle(-10), Output = GetStdHandle(-11), Error = GetStdHandle(-12),
    };
    start.Size = Marshal.SizeOf(start);
    Started started;
    StringBuilder line = new StringBuilder("\"" + program + "\" \"" + script + "\"" + Typed());
    if (!CreateProcessW(program, line, IntPtr.Zero, IntPtr.Zero, true, 0, IntPtr.Zero, null, ref start, out started)) {
      Console.Error.WriteLine("Could not start " + program);
      return 1;
    }
    WaitForSingleObject(started.Process, Forever);
    int code;
    GetExitCodeProcess(started.Process, out code);
    return code;
  }
}
