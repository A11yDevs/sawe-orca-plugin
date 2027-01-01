# SAWE for Orca

A side panel for [Orca](https://github.com/stablyai/orca) that shows what [SAWE](https://github.com/A11yDevs/sawe) knows about the work open in your workspace: next step, blockers, findings, operations and what is still unknown.

**Status:** 0.2.0 is in development: what is below is of it. The released one is 0.1.0, for [SAWE 1.4.0](https://github.com/A11yDevs/sawe/releases/tag/v1.4.0). Its acceptance passed in Orca 1.4.326 on macOS, with a candidate package of SAWE 1.4.0, before the released one ([docs/aceite.md](docs/aceite.md)). Part of the [SAWE 1.4.0](https://github.com/A11yDevs/sawe/issues/170) plan.

## What it does

- Queries the `sawe` installed on your machine and displays the answer.
- Read-only. It does not record anything, dispatch agents, publish or merge.
- Optional for using SAWE: the command line offers the same queries.

## Requirements

- Orca 1.4.291 or later, desktop app.
- [SAWE 1.4.0](https://github.com/A11yDevs/sawe/releases/tag/v1.4.0), with a profile that declares the `panel` consumer.
- `opa`, `gh` and `orca` installed, with `gh` authenticated by `gh auth login`: Orca does not pass `GH_TOKEN` to plugins.

In Orca, under Settings > Plugins > SAWE, give the path of `sawe` and, if needed, the folders of those tools. Orca does not pass `XDG_CONFIG_HOME` or `XDG_STATE_HOME` either: if whoever coordinates the work uses them, give both base folders there too. With another state folder, the panel would read another journal, and it always shows which folders it uses. `gh` uses its login in that configuration folder, if there is one, or the usual one in `~/.config/gh`.

With no path, the panel looks for `sawe` in those folders, in `/opt/homebrew/bin`, in `/usr/local/bin` and in `~/.local/bin`, where the installer of SAWE puts it.

Open the panel in a workspace. If something is wrong in the installation, it says what, before there is a profile; **Diagnóstico** says it at any time. Then it offers the work that has a pending operation in the folder of this workspace, the works of your other workspaces, the pending ones of each profile, and the profiles. One click associates, and nothing is associated without one. You can also type the profile and the work, as `OWNER/REPO#N`. The plugin remembers it for that workspace, and the other workspaces keep theirs. The settings and that association are what goes to disk. Workspaces on another machine are not supported.

The panel always says how long ago the work was read, and marks a reading of more than 5 minutes as old. It asks again when you choose **Atualizar** and after a signal: the panel opens, you go to another workspace, or an agent of that work stops. A signal asks only if the last reading is more than a minute old; the one of an agent that stops waits until it is, and only a reading that began after it, and succeeded, answers it. After a failure, signals wait 1, 2, 4, 8 and then 15 minutes. Nothing is asked in an interval or with the panel closed, so a merge made outside Orca may not show until the next reading. The last reading of up to 12 works stays in memory, never on disk, and is shown at once when you come back to it.

To know that an agent stopped, 0.2.0 asks for one more permission, `agent:read`, which you approve when you update. It gives more than the panel uses: only the workspace and the state are read, never the title of the session. The state only tells when to ask, and is never shown as proof that something is done. Without that permission, the panel works without that signal and says so in **Ajuda**.

With more than one Orca window, the panel may show the workspace of another window, because Orca tells the same one to all of them. The name that is shown is the one that counts: check it before you associate a work.

The agent that coordinates should call `host.whoami@1` when it starts, to know whether SAWE recognizes it. The panel cannot see the permissions that the platform gives to that agent: if the platform refuses a command, the panel does not show it.

## Security

The plugin runs `sawe` in a process with your account's privileges. This is not isolation, and Orca asks for your approval before enabling it. The plugin does not request or store credentials.

## Development

JavaScript, with no runtime dependencies and no build step. See [AGENTS.md](AGENTS.md). What the maintainer checks in Orca before a release is in [docs/aceite.md](docs/aceite.md), in Portuguese. The specification is in [SAWE](https://github.com/A11yDevs/sawe/blob/main/docs/specs/1.4.0/especificacao-painel.md), in Portuguese.
