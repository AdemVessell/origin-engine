# License choice

The owner chose MIT. Copyright 2026 Adem Arkhē. The text is in [LICENSE](LICENSE).

This note keeps the comparison that was used to decide.

Two licenses that fit a free public reference prototype:

## MIT

- Very short. Users can use, copy, modify, and distribute, including in commercial work.
- The only ongoing duty is to keep the copyright notice and the license text.
- No explicit patent grant. A later contributor who owns a patent on something in the code is not clearly promising not to sue.
- Familiar to judges, students, and small teams. Low friction if the goal is “please run this and learn from it.”

## Apache-2.0

- Same broad permission to use, modify, and distribute, including commercially.
- Includes an explicit patent license from contributors. That matters if the prototype is later used next to real customs software.
- Requires keeping `NOTICE` text if someone adds one, and says that modified files should carry a notice of the change.
- Longer and easier to apply incorrectly. Still a common choice for infrastructure-shaped projects.

## How this was chosen

MIT was chosen: the shortest “run and learn” license, with the copyright notice kept on every copy. Apache-2.0 was the alternative if a patent grant had been required. It was not.
