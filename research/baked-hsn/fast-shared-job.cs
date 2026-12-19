using System;
using System.Text;
using System.Runtime.InteropServices;
using System.ComponentModel;
public static class SwarmJob {
 [StructLayout(LayoutKind.Sequential)] struct SA { public int len; public IntPtr descriptor; public int inherit; }
 [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)] struct SI { public int cb; public string reserved,desktop,title; public int x,y,xs,ys,xc,yc,fill,flags; public short show,reserved2; public IntPtr ptr,input,output,error; }
 [StructLayout(LayoutKind.Sequential)] struct PI { public IntPtr process,thread; public uint pid,tid; }
 [StructLayout(LayoutKind.Sequential)] struct BASIC { public long a,b; public uint flags; public UIntPtr min,max; public uint count; public UIntPtr affinity; public uint priority,scheduling; }
 [StructLayout(LayoutKind.Sequential)] struct IO { public ulong a,b,c,d,e,f; }
 [StructLayout(LayoutKind.Sequential)] struct ACCOUNT { public long a,b,c,d; public uint faults,total,active,terminated; }
 [StructLayout(LayoutKind.Sequential)] struct EXT { public BASIC basic; public IO io; public UIntPtr a,b,c,d; }
 [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr sa,string name);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool SetInformationJobObject(IntPtr job,int kind,IntPtr ptr,uint len);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool QueryInformationJobObject(IntPtr job,int kind,IntPtr ptr,uint len,IntPtr returned);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateJobObject(IntPtr job,uint code);
 [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern IntPtr CreateFile(string name,uint access,uint share,ref SA sa,uint creation,uint flags,IntPtr template);
 [DllImport("kernel32.dll",SetLastError=true,CharSet=CharSet.Unicode)] static extern bool CreateProcess(string exe,StringBuilder args,IntPtr a,IntPtr b,bool inherit,uint flags,IntPtr env,string cwd,ref SI si,out PI pi);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint ResumeThread(IntPtr thread);
 [DllImport("kernel32.dll",SetLastError=true)] static extern uint WaitForSingleObject(IntPtr handle,uint timeout);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool GetExitCodeProcess(IntPtr process,out uint code);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateProcess(IntPtr process,uint code);
 [DllImport("kernel32.dll",SetLastError=true)] static extern bool CloseHandle(IntPtr handle);
 static void Check(bool value,string op) { if (!value) throw new Win32Exception(Marshal.GetLastWin32Error(),op); }
 static void DrainJob(IntPtr job) { int size=Marshal.SizeOf(typeof(ACCOUNT)); IntPtr p=Marshal.AllocHGlobal(size); try { var timer=System.Diagnostics.Stopwatch.StartNew(); while(true) { Check(QueryInformationJobObject(job,1,p,(uint)size,IntPtr.Zero),"QueryInformationJobObject"); var state=(ACCOUNT)Marshal.PtrToStructure(p,typeof(ACCOUNT)); if(state.active==0)return; if(timer.ElapsedMilliseconds>5000)throw new Exception("Job descendants did not terminate"); System.Threading.Thread.Sleep(10); } } finally { Marshal.FreeHGlobal(p); } }
 static string Quote(string s) { var b=new StringBuilder("\""); int n=0; foreach(char c in s) { if(c=='\\'){n++;continue;} if(c=='"'){b.Append('\\',2*n+1);b.Append(c);n=0;continue;} b.Append('\\',n);n=0;b.Append(c); } b.Append('\\',2*n);return b.Append('"').ToString(); }
 public static string Run(string exe,string[] args,string cwd,string stdout,string stderr,int timeout) {
  IntPtr job=IntPtr.Zero,o=IntPtr.Zero,e=IntPtr.Zero,input=IntPtr.Zero; PI pi=new PI();bool assigned=false,timed=false;
  try {
   job=CreateJobObject(IntPtr.Zero,null);Check(job!=IntPtr.Zero,"CreateJobObject");var limits=new EXT();limits.basic.flags=0x2000;int n=Marshal.SizeOf(limits);IntPtr p=Marshal.AllocHGlobal(n);
   try {Marshal.StructureToPtr(limits,p,false);Check(SetInformationJobObject(job,9,p,(uint)n),"SetInformationJobObject");} finally {Marshal.FreeHGlobal(p);}
   var sa=new SA {len=Marshal.SizeOf(typeof(SA)),inherit=1};o=CreateFile(stdout,0x40000000,1,ref sa,1,0,IntPtr.Zero);Check(o!=new IntPtr(-1),"stdout");e=CreateFile(stderr,0x40000000,1,ref sa,1,0,IntPtr.Zero);Check(e!=new IntPtr(-1),"stderr");input=CreateFile("NUL",0x80000000,3,ref sa,3,0,IntPtr.Zero);Check(input!=new IntPtr(-1),"stdin");
   var si=new SI {cb=Marshal.SizeOf(typeof(SI)),flags=0x100,input=input,output=o,error=e};var cmd=new StringBuilder(Quote(exe));foreach(string arg in args)cmd.Append(' ').Append(Quote(arg));
   Check(CreateProcess(exe,cmd,IntPtr.Zero,IntPtr.Zero,true,0x08000004,IntPtr.Zero,cwd,ref si,out pi),"CreateProcess suspended");Check(AssignProcessToJobObject(job,pi.process),"AssignProcessToJobObject");assigned=true;Check(ResumeThread(pi.thread)!=0xffffffff,"ResumeThread");
   uint wait=WaitForSingleObject(pi.process,(uint)timeout);if(wait==0x102){timed=true;Check(TerminateJobObject(job,124),"TerminateJobObject");wait=WaitForSingleObject(pi.process,5000);}Check(wait==0,"WaitForSingleObject");uint code;Check(GetExitCodeProcess(pi.process,out code),"GetExitCodeProcess");Check(TerminateJobObject(job,125),"Terminate descendants");DrainJob(job);return String.Format("{{\"exitCode\":{0},\"timedOut\":{1}}}",code,timed?"true":"false");
  } finally {
   if(pi.process!=IntPtr.Zero&&!assigned)TerminateProcess(pi.process,126);if(job!=IntPtr.Zero)CloseHandle(job);if(pi.thread!=IntPtr.Zero)CloseHandle(pi.thread);if(pi.process!=IntPtr.Zero)CloseHandle(pi.process);
   if(o!=IntPtr.Zero&&o!=new IntPtr(-1))CloseHandle(o);if(e!=IntPtr.Zero&&e!=new IntPtr(-1))CloseHandle(e);if(input!=IntPtr.Zero&&input!=new IntPtr(-1))CloseHandle(input);
  }
 }
}
