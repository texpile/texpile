// Windows file dialog for Texpile, run as its own process. Request on stdin, one UTF-8 line each: kind (folder,
// folders, file, save), owner HWND, title, default path, then filters as "Name|ext;ext". Chosen paths go to stdout,
// one per line. Exit 0 = chosen, 1 = cancelled, 2 = error on stderr.
using System;
using System.IO;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;

static class FileDialog
{
	[ComImport, Guid("DC1C5A9C-E88A-4dde-A5A1-60F82A20AEF7")]
	class FileOpenDialogCoClass { }

	[ComImport, Guid("C0B4E2F3-BA21-4773-8DBA-335EC946EB8B")]
	class FileSaveDialogCoClass { }

	[ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	interface IShellItem
	{
		void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppv);
		void GetParent(out IShellItem ppsi);
		void GetDisplayName(uint sigdnName, [MarshalAs(UnmanagedType.LPWStr)] out string ppszName);
	}

	[ComImport, Guid("B63EA76D-1F85-456F-A19C-48159EFA858B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	interface IShellItemArray
	{
		void BindToHandler(IntPtr pbc, ref Guid bhid, ref Guid riid, out IntPtr ppvOut);
		void GetPropertyStore(int flags, ref Guid riid, out IntPtr ppv);
		void GetPropertyDescriptionList(IntPtr keyType, ref Guid riid, out IntPtr ppv);
		void GetAttributes(int attribFlags, uint sfgaoMask, out uint psfgaoAttribs);
		void GetCount(out uint pdwNumItems);
		void GetItemAt(uint dwIndex, out IShellItem ppsi);
	}

	[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
	struct FilterSpec
	{
		[MarshalAs(UnmanagedType.LPWStr)] public string Name;
		[MarshalAs(UnmanagedType.LPWStr)] public string Spec;
	}

	// IFileOpenDialog: IModalWindow and IFileDialog's methods in vtable order, then its own two
	[ComImport, Guid("d57c7288-d4ad-4768-be02-9d969532d960"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	interface IFileOpenDialog
	{
		[PreserveSig] int Show(IntPtr parent);
		void SetFileTypes(uint cFileTypes, [MarshalAs(UnmanagedType.LPArray)] FilterSpec[] rgFilterSpec);
		void SetFileTypeIndex(uint iFileType);
		void GetFileTypeIndex(out uint piFileType);
		void Advise(IntPtr pfde, out uint pdwCookie);
		void Unadvise(uint dwCookie);
		void SetOptions(uint fos);
		void GetOptions(out uint pfos);
		void SetDefaultFolder(IShellItem psi);
		void SetFolder(IShellItem psi);
		void GetFolder(out IShellItem ppsi);
		void GetCurrentSelection(out IShellItem ppsi);
		void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
		void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
		void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
		void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
		void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
		void GetResult(out IShellItem ppsi);
		void AddPlace(IShellItem psi, int fdap);
		void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string pszDefaultExtension);
		void Close(int hr);
		void SetClientGuid(ref Guid guid);
		void ClearClientData();
		void SetFilter(IntPtr pFilter);
		void GetResults(out IShellItemArray ppenum);
		void GetSelectedItems(out IShellItemArray ppsai);
	}

	// the IFileDialog part of the save dialog, which is all it needs
	[ComImport, Guid("42f85136-db7e-439c-85f1-e4075d135fc8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
	interface IFileDialog
	{
		[PreserveSig] int Show(IntPtr parent);
		void SetFileTypes(uint cFileTypes, [MarshalAs(UnmanagedType.LPArray)] FilterSpec[] rgFilterSpec);
		void SetFileTypeIndex(uint iFileType);
		void GetFileTypeIndex(out uint piFileType);
		void Advise(IntPtr pfde, out uint pdwCookie);
		void Unadvise(uint dwCookie);
		void SetOptions(uint fos);
		void GetOptions(out uint pfos);
		void SetDefaultFolder(IShellItem psi);
		void SetFolder(IShellItem psi);
		void GetFolder(out IShellItem ppsi);
		void GetCurrentSelection(out IShellItem ppsi);
		void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string pszName);
		void GetFileName([MarshalAs(UnmanagedType.LPWStr)] out string pszName);
		void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string pszTitle);
		void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string pszText);
		void SetFileNameLabel([MarshalAs(UnmanagedType.LPWStr)] string pszLabel);
		void GetResult(out IShellItem ppsi);
		void AddPlace(IShellItem psi, int fdap);
		void SetDefaultExtension([MarshalAs(UnmanagedType.LPWStr)] string pszDefaultExtension);
	}

	[DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
	static extern void SHCreateItemFromParsingName(string pszPath, IntPtr pbc, ref Guid riid, out IShellItem ppv);

	[DllImport("kernel32.dll", SetLastError = true)]
	static extern bool SetProcessMitigationPolicy(int policy, ref uint value, IntPtr length);

	const uint FOS_OVERWRITEPROMPT = 0x2;
	const uint FOS_PICKFOLDERS = 0x20;
	const uint FOS_FORCEFILESYSTEM = 0x40;
	const uint FOS_ALLOWMULTISELECT = 0x200;
	const uint SIGDN_FILESYSPATH = 0x80058000;
	const int HRESULT_CANCELLED = unchecked((int)0x800704C7);
	const int ProcessSignaturePolicy = 8;

	static IShellItem ItemFor(string path)
	{
		Guid iid = typeof(IShellItem).GUID;
		IShellItem item;
		SHCreateItemFromParsingName(path, IntPtr.Zero, ref iid, out item);
		return item;
	}

	static string PathOf(IShellItem item)
	{
		string path;
		item.GetDisplayName(SIGDN_FILESYSPATH, out path);
		return path;
	}

	static FilterSpec[] ReadFilters(List<string> lines)
	{
		var specs = new List<FilterSpec>();
		for (int i = 4; i < lines.Count; i++)
		{
			string[] parts = lines[i].Split('|');
			if (parts.Length != 2 || parts[1].Length == 0) continue;
			var patterns = new List<string>();
			foreach (string ext in parts[1].Split(';')) patterns.Add(ext == "*" ? "*.*" : "*." + ext);
			specs.Add(new FilterSpec { Name = parts[0], Spec = string.Join(";", patterns.ToArray()) });
		}
		return specs.ToArray();
	}

	// a shell menu add-on that is not Microsoft's can deadlock while it loads (Autodesk Inventor's does on
	// right-click), so from here on this process loads Microsoft-signed DLLs only
	static void AllowMicrosoftDllsOnly()
	{
		uint microsoftSignedOnly = 1;
		SetProcessMitigationPolicy(ProcessSignaturePolicy, ref microsoftSignedOnly, new IntPtr(4));
	}

	static int Run(TextWriter output)
	{
		var lines = new List<string>();
		using (var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false)))
		{
			string line;
			while ((line = input.ReadLine()) != null) lines.Add(line);
		}
		while (lines.Count < 4) lines.Add("");
		string kind = lines[0];
		IntPtr owner = new IntPtr(long.Parse(lines[1].Length > 0 ? lines[1] : "0"));
		string title = lines[2];
		string defaultPath = lines[3];
		FilterSpec[] filters = ReadFilters(lines);
		bool save = kind == "save";

		IFileOpenDialog open = save ? null : (IFileOpenDialog)new FileOpenDialogCoClass();
		IFileDialog dialog = save ? (IFileDialog)new FileSaveDialogCoClass() : (IFileDialog)open;
		uint options;
		dialog.GetOptions(out options);
		options |= FOS_FORCEFILESYSTEM;
		if (save) options |= FOS_OVERWRITEPROMPT;
		if (kind == "folder" || kind == "folders") options |= FOS_PICKFOLDERS;
		if (kind == "folders") options |= FOS_ALLOWMULTISELECT;
		dialog.SetOptions(options);
		if (title.Length > 0) dialog.SetTitle(title);
		if (filters.Length > 0)
		{
			dialog.SetFileTypes((uint)filters.Length, filters);
			string first = filters[0].Spec.Split(';')[0];
			if (save && first != "*.*") dialog.SetDefaultExtension(first.Substring(2));
		}
		if (defaultPath.Length > 0)
		{
			if (Directory.Exists(defaultPath)) dialog.SetFolder(ItemFor(defaultPath));
			else
			{
				string folder = Path.IsPathRooted(defaultPath) ? Path.GetDirectoryName(defaultPath) : null;
				if (!string.IsNullOrEmpty(folder) && Directory.Exists(folder)) dialog.SetFolder(ItemFor(folder));
				dialog.SetFileName(Path.GetFileName(defaultPath));
			}
		}

		AllowMicrosoftDllsOnly();
		int hr = dialog.Show(owner);
		if (hr == HRESULT_CANCELLED) return 1;
		Marshal.ThrowExceptionForHR(hr);

		if (open != null)
		{
			IShellItemArray results;
			open.GetResults(out results);
			uint count;
			results.GetCount(out count);
			for (uint i = 0; i < count; i++)
			{
				IShellItem item;
				results.GetItemAt(i, out item);
				output.WriteLine(PathOf(item));
			}
		}
		else
		{
			IShellItem item;
			dialog.GetResult(out item);
			output.WriteLine(PathOf(item));
		}
		return 0;
	}

	[STAThread]
	static int Main()
	{
		// opened before the dialog: once only Microsoft DLLs may load, nothing new should need loading
		var output = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false));
		try
		{
			int code = Run(output);
			output.Flush();
			return code;
		}
		catch (Exception e)
		{
			Console.Error.WriteLine(e.Message);
			return 2;
		}
	}
}
