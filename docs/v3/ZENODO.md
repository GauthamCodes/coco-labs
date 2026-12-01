# Archiving COCO Lab on Zenodo (Gautham's steps)

Zenodo gives each GitHub release a DOI and an archived copy. Connecting it needs Gautham's GitHub and Zenodo
accounts, so this is a list of steps for him, not something the agent did. Nothing here has been run.

## Once

1. Sign in at <https://zenodo.org> with GitHub (Log in → GitHub). Zenodo asks for permission to read your
   repositories and to receive release webhooks.
2. Zenodo → your account menu → **GitHub**. Find `GauthamCodes/coco-labs` in the list (press **Sync now** if it is
   not there) and switch it **On**. From now on every new GitHub release is archived.
3. Zenodo reads `CITATION.cff` (title, authors, version, licence, keywords) for the record's metadata; check it is
   right before the next release. Optional: a `.zenodo.json` in the repository overrides it (not needed while
   CITATION.cff is complete).

## For v3.0.0

The v3.0.0 GitHub release exists before Zenodo is switched on, and Zenodo archives only releases published after
the switch. Two choices:

- **Archive v3.0.0 itself:** on GitHub, edit the v3.0.0 release, save it as a draft, then publish it again (a new
  "published" event; the tag stays). Or
- **Archive the next release** (v3.0.1 or later) and leave v3.0.0 unarchived.

## After the first archive

1. Zenodo shows the record with two DOIs: a **concept DOI** (all versions) and a **version DOI** (this release).
2. Add the concept DOI to `CITATION.cff` (`doi:`) and to the README's citation section, and a DOI badge if wanted;
   commit it (a small PR).
3. The paper and the site's "Cite" block can then cite the concept DOI.

## What it costs

Zenodo is free for this size (one record per release; the GitHub source archive of a release, a few hundred MB at
most). No money and nothing is published by the agent: Gautham switches it on.
