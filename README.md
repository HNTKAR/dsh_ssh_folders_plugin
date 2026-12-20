# SSH folders

Runs a Session's file, search, and shell tools on an SSH folder, adds SSH hosts to the terminal selector, and previews remote files in the right sidebar.

## Session tools on an SSH folder

1. In the sidebar's **Workspaces** header, choose **Add a folder on another machine**, beside **Add workspace**.
2. Choose an SSH host, select a folder on that host in the directory browser, and confirm.
3. Start a New Session in the workspace that appears.
4. File reads and writes, searches, and shell commands of that Session run on that host in that folder.

In the sidebar's workspace list, a workspace added this way carries this plugin's cloud mark — the folder-with-a-cloud glyph used by **Add a folder on another machine** — instead of the folder icon of a workspace on this machine, so the two tell apart at a glance. Like a regular folder icon, the mark keeps the normal colour and turns blue only while that workspace is the selected one. It opens and closes like one as well: expanding the workspace switches the mark to the open-folder form of the cloud glyph.

The file tree, terminals, and diffs in the window keep showing the local machine. A Session of such a workspace uses that one machine, so the model has no `change_host` tool.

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

# SSH フォルダ

新しいセッションのファイルの読み書き・検索・シェルのツールを SSH 先のフォルダで実行し、新しいターミナルの候補に SSH ホストを追加し、右サイドバーでリモートファイルをプレビューします。

## SSH 先のフォルダをセッションの対象にする

1. サイドバーの **ワークスペース** ヘッダーで、**ワークスペースを追加** の隣にある **別のマシン上のフォルダを追加** を選びます。
2. SSH 先のホストを選び、ディレクトリブラウザでそのホストのフォルダを選んで確定します。
3. 表示されたワークスペースで **新しいセッション** を開きます。
4. そのセッションのファイルの読み書き、検索、シェルコマンドは、そのホストのフォルダを対象に実行されます。

この方法で追加したワークスペースは、サイドバーのワークスペース一覧で、このマシン上のワークスペースのフォルダアイコンに代わってこのプラグインの雲マーク（**別のマシン上のフォルダを追加** と同じ、フォルダに雲が重なるマーク）表示になります。これで両者を一目で区別できます。通常のフォルダアイコンと同じく、選択中のワークスペースのときだけ青くなります。開閉もしており、ワークスペースを展開すると雲マークが開いたフォルダの形に切り替わります。

画面のファイルツリー、ターミナル、差分はローカルのままです。そのワークスペースのセッションはその 1 台のマシンだけを使うため、モデルに `change_host` ツールは表示されません。

## 新しいターミナルで SSH ホストを選ぶ

サイドバーの **新しいターミナル** の横にある下向き矢印からシェルメニューを開きます。メニューには `~/.ssh/config` の具体的な `Host` エイリアスごとに **yolu-laptop (SSH)** のような項目が追加されます。**新しいターミナル** の本体ボタンは記憶したシェルを直接開くため、リモートホストを選ぶときは下向き矢印を使ってください。リモートの項目を選ぶと、そのタブで `ssh -F ~/.ssh/config <エイリアス>` を実行するターミナルが開きます。ローカルのシェルの選択肢は残ります。リモートのシェルは SSH ユーザーのホームディレクトリから始まり、セッションで選択中のリモートフォルダには移動しません。

ターミナルの候補はプロファイルの読み込み時に作成されます。`~/.ssh/config` を編集した後は、新しいエイリアスをターミナルのメニューに反映するために **プラグイン** 画面からプラグインを再読み込みするか、DSH を再起動してください。ブラウザの再読み込みだけでは再構成されません。セッションのホスト選択は設定ファイルの変更を常時反映します。

## リモートファイル

サイドバーのガイドから **SSH ファイル** を開くか、[ファイル] ページのヘッダーにある **SSH ファイル** をクリックします。SSH ホストを選んでフォルダを移動し、ファイルを選択すると、そのファイルの内容が専用のプレビュータブで開きます。UTF-8 テキスト、一般的な画像、PDF をプレビューできます。セッションがすでに SSH のフォルダを対象にしている場合は、そのホストとフォルダから始まります。それ以外はホスト選択から始めます。ページのヘッダーにある **ホストを再読み込み** で SSH ホストの一覧を更新でき、ファイルをプレビューしている間もホストとフォルダの状態を保ちます。

SSH ファイルの閲覧は読み取り専用です。テキストは 2 MiB、画像と PDF は 16 MiB までプレビューできます。それ以外のバイナリファイルはプレビューできない旨が表示されます。セッションのツールと同じ実行ホストを使うため、ホスト鍵の信頼と、下記の Node ベースの実行デーモンが必要です。

## ホストの候補

ホストは `~/.ssh/config` から読み込み、具体的な `Host` エントリをすべて候補にします。このファイルを変更すると、プラグインを再インストールしなくてもセッションのホスト選択が更新されます。Git 専用のエイリアスなど、汎用マシンではないエントリも候補に表示されますが、ツールやシェルセッションには使えません。

## 必要条件

- 接続先に SSH サーバーと対応するログインシェルがあること
- リモートのターミナル項目を使うためのローカルの OpenSSH クライアント（`ssh`）
- ホスト鍵が `~/.ssh/known_hosts` に記録済みか、`ssh.hostKeys` でピン留めされていること
- 初回接続時に、対応するプラットフォームと認識できた接続先へ実行デーモンと Node を導入します。接続先に Node がある場合は `exec-host-ssh-config` 行の `ssh.node` を指定してください。
- リモートのターミナル項目はローカルマシン用の POSIX シェルスクリプトです。Windows では作成されません。
- 接続先でコマンドサンドボックスを起動できない場合、シェルコマンドは **完全権限** でのみ実行されます。
