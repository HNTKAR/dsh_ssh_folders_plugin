# SSH folders

Runs a Session's file, search, and shell tools on an SSH folder, adds SSH hosts to the terminal selector, and previews remote files in the right sidebar.

## Session tools on an SSH folder

1. In the sidebar's **Workspaces** header, choose **Add a folder on another machine**, beside **Add workspace**.
2. Choose an SSH host, select a folder on that host in the directory browser, and confirm.
3. Start a New Session in the workspace that appears.
4. File reads and writes, searches, and shell commands of that Session run on that host in that folder.

In the sidebar's workspace list, a workspace added this way carries this plugin's cloud mark — the folder-with-a-cloud glyph used by **Add a folder on another machine** — instead of the folder icon of a workspace on this machine, so the two tell apart at a glance. Like a regular folder icon, the mark keeps the normal colour and turns blue only while that workspace is the selected one. It opens and closes like one as well: expanding the workspace switches the mark to the open-folder form of the cloud glyph.

The file tree, terminals, and diffs in the window keep showing the local machine. A Session of such a workspace uses that one machine, so the model has no `change_host` tool.

## Work on a local mirror of the remote folder (`/local` and `/remote`)

`/local` pulls every file of the Session's remote folder into a per-session temporary folder on this machine (`<temp>/dsh-ssh-folders/mirrors/<session>`), moves the Session's working directory there, and records the mirror. From then on the Session's file, search, and shell tools run on that local copy. When a response completes (`turn/end`), every change the local copy holds — new or modified files and files deleted since the mirror was pulled — is pushed to the remote folder automatically; the push repeats after every completed response until `/remote` runs.

`/remote` pushes the remaining changes one last time, deletes the local mirror folder, and places the Session's tool calls back on the remote folder.

Notes:

- The mirror covers regular files up to 32 MiB each; symlinks, other entry types, and larger files are skipped and reported in the `/local` result. Empty directories created locally are not recreated remotely; files inside a new local directory create their remote parents on sync.
- While the mirror exists, the local copy wins: a file changed only on the remote keeps its remote version, but a file changed locally replaces whatever the remote holds.
- The mirror state is persisted under the DSH state directory, so a DSH restart keeps the mode; if the temporary folder was cleaned, the next sync reports the loss and `/remote` returns the Session to remote.
- While in local mode the Session is allowed the local machine only, so the model has no `change_host` tool; `/remote` restores the remote-only list.

## New terminals on an SSH host

Open the shell menu with the chevron beside **New terminal** in the sidebar; the menu includes one entry per concrete `Host` alias of `~/.ssh/config`, named such as **yolu-laptop (SSH)**. The main **New terminal** button opens the remembered shell directly, so use the chevron to pick a remote host. Choosing a remote entry opens a terminal that runs `ssh -F ~/.ssh/config <alias>` in that tab. The local shell choices remain available. The remote shell starts in the SSH user's home directory, not in the Session's selected remote folder.

The terminal entries are computed when the profile loads. After editing `~/.ssh/config`, reload the plugin from **Plugins** (or restart DSH) for the terminal menu to pick up the new aliases; a browser refresh alone does not recompute them. The Session host picker reads the file continuously.

## Remote files

Open **SSH files** from the sidebar guide, or click **SSH files** in the header of the Files page. Choose an SSH host, browse its folders, and select a file. A selected file opens in its own preview tab with UTF-8 text, common images, or PDF content. When the Session already targets an SSH folder, the page starts at that host and folder; otherwise choose a host from the selector. **Reload hosts** in the page header refreshes the SSH host list, and the page keeps its host and folder while you preview files.

The SSH file browser is read-only. It supports text up to 2 MiB and images/PDF up to 16 MiB; other binary files are reported without a preview. It reads through the same execution host as the Session tools, so the host needs a trusted host key and the Node-based execution daemon described below.

## Hosts

Hosts are read from `~/.ssh/config`, and every concrete `Host` entry is offered. Changes to that file update the Session host picker without reinstalling the plugin. Entries that are not general-purpose machines, such as a Git-only alias, also appear and cannot be used to run tools or shell sessions.

## Requirements

- An SSH server and a supported login shell on the destination.
- A local OpenSSH client (`ssh`) for the remote terminal entries.
- A trusted host key, recorded in `~/.ssh/known_hosts` or pinned in `ssh.hostKeys`.
- On first connection, DSH installs an execution daemon and Node for a recognized destination platform. If Node is already installed there, set `ssh.node` on the `exec-host-ssh-config` row.
- The remote terminal entries are POSIX shell launchers for the local machine; they are not generated on Windows.
- If the command sandbox cannot start on the destination, shell commands run only with **Full access**.
