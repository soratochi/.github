# Public repository privacy automation

Use Git 2.56+, Node 22+, GitHub CLI and a reviewed checkout of soratochi/.github.
Keep a nonempty JSON array of private terms in `~/.soratochi/privacy-v1/private-terms.json`
with access limited to your OS account. Keep this file off GitHub.

## Install on each machine

Run `node automation/bootstrap.mjs setup` from the reviewed checkout. On Windows
add the installed standard-b directory to your user PATH or use the script by full path.
The command saves a backup under `~/.soratochi` before adding one conditional Git config include.
Repeat after reviewing changes to the bootstrap or trusted local tools.

Git checks the remote URL and a second check requires a matching origin. Supported URLs
use lowercase github.com and soratochi with HTTPS, scp-style Git SSH or ssh:// on the
default port. Normal clone sets bot identity at initial checkout. For empty repositories,
no-checkout clones or manually added origins, run
`node ~/.soratochi/standard-b/bootstrap.mjs initialize` after adding origin.
Existing local identities are never overwritten. Check both identities before committing.
Custom aliases, other Git clients, renamed origins and bypass flags need separate review.
After changing origin away from the organization, review the clone's local identity.

## Create a public repository

From a parent directory in PowerShell use `New-SoratochiRepository sample-name`
or add `-Npm` for a minimal dist-based npm library.
Use the soratochi-bot login. The command scans a local commit before creating
the public repository, applies email rules before push and leaves existing names alone.
Inspect local and remote state before retrying a partial failure. No release is created.
For npm, verify the package name, ownership, license and Trusted Publishing registration
for publish.yml in npm before the first release. Do not tag a placeholder package.
No registry credentials are installed.

## Audit and repair

The read-only coverage workflow checks public repositories every six hours.
On **one** Windows maintenance machine, run `./automation/schedule.ps1` once after setup.
The task runs `node ~/.soratochi/standard-b/manage.mjs sync` every six hours
under the signed-in user using the active GitHub CLI account. It requires the bot
with ruleset administration, repository contents, workflows and PR permissions.
It stops on a different login. No credentials are copied to CI.
Use the same command with `audit` instead of `sync` for a read-only file comparison.

Sync reads approved shared files from the main branch as data. Keep hashes of
previous managed versions in baseline.json when updating templates.
It creates missing email rules and proposes changes on review branches.
It does not run target project code, merge PRs, change established publish
workflows or modify npm trust. Unsupported package layouts, missing OIDC setup,
customized templates, forks, existing rule conflicts and incomplete histories
need human review. Archived and disabled repositories are excluded.
Empty repositories need a first commit before a PR can be created.
External creation can expose data before the next check. Prefer the creation command.

## Test and remove

Run `node automation/test.mjs` for offline tests using disposable repositories,
local-only Git transport and simulated GitHub administration.
To disable scheduled repairs unregister Soratochi-Privacy-Sync. Remove only
the standard-b/routes.gitconfig include from your global config to stop automatic
activation. Existing local identity and hook settings remain. Restore only the
settings you need from the dated backup to preserve unrelated changes.
