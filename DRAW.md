# Running the DOTY draw

The draw tool lives at `/admin/draw`, behind the organiser login, under the
**Draw** link in the admin header. It runs the knockout for the three titles on
the night: check-in, the random draw, paddle results and the final 4 in each
category. Every category stops at its final 4. There are no semi-finals and no
final in the tool.

Show: Saturday 28 November 2026. Judges: Preetham Thukaram, Kim Tosi, John Bryson.

## The short version

1. Use one laptop and one browser for the whole night. Use a normal window. A
   private window loses the draw when it closes.
2. Running order is **Puppy, then Neuter, then Show Dog**. Run one category
   through to its final 4, then start the next category.
3. For each category: **Check-in, Draw, Matches, Results**.
4. A backup file downloads by itself each time a round finishes. **Save backup**
   on the Matches step takes one at any other time.
5. Each category stops at its final 4. The three final 4s are on the
   **Overall** tab.

## Bracket sizes

The bracket is the next power of two at or above the number of dogs checked in.
The empty places are byes, and byes go to the top seeds. A dog with a bye goes
straight to the next round.

| Category | Expected dogs | Bracket | Byes | Matches to judge | Rounds |
| --- | --- | --- | --- | --- | --- |
| Puppy of the Year | 48 | 64 | 16 | 44 | Round of 64 (16 matches, 16 byes), Round of 32, Round of 16, Quarter-final |
| Neuter of the Year | 11 | 16 | 5 | 7 | Round of 16 (3 matches, 5 byes), Quarter-final |
| Show Dog of the Year | 63 | 64 | 1 | 59 | Round of 64 (31 matches, 1 bye), Round of 32, Round of 16, Quarter-final |

The expected counts are from the printed catalogue of 12 November 2026: 122 dogs across
the three categories, with a dog in two categories counted in both. The tool
works the bracket out from the number actually checked in, so 47 puppies gives a
bracket of 64 with 17 byes. The four quarter-final winners are the final 4, and judging stops there.

## The check-in list and the catalogue

The check-in lists are lined up with the printed catalogue of 12 November 2026,
held in `src/data/catalogue2026.ts`:

- Every dog shows its **catalogue number** (Puppy 1 to 48, Show Dog 65 to 127,
  Neuter 130 to 140), on check-in, on the judging card and in the bracket.
  Catalogue numbers 49 to 64 and 128 to 129 are not used. PANDORRAS HELL OF A
  WINTER is printed as 18 in the catalogue, a misprint: it is number 45, and
  the first 18 is the correct 18.
  Check-in is in number order and the search box finds a number.
- Test entries and one entry that was made twice are left out, so the counts
  are 48, 11 and 63.
- The puppy the committee entered by hand (number 33) is added.
- A dog that is in the entry system but not in the catalogue is never dropped. It
  stays in the list with no number and a red notice names it.
- A line at the foot of the page lists what was left out and what was added.

## Step by step on the night

### 1. Check-in

- Open `/admin/draw` and sign in. The four boxes across the top are the three
  categories and Overall. Each category box shows where it is up to, and the
  one to work on is marked **Up now**.
- Step **1 Check-in** lists every entered dog with its breed, Dogs NZ
  registration and exhibitor.
- Tick each dog that is present. **Check all** then unticking the absent dogs is
  usually quickest. The search box finds a dog by name, breed, registration or
  exhibitor. **Not checked in** shows only the dogs still to tick.
- The bar at the top reads "Checked in 47 of 48 expected" and stays in view
  while you scroll. With 15 or fewer dogs missing, their names are listed.
- A dog missing from the list: fill in **Add a dog missing from entries**. It is
  added and ticked. A dog added by mistake has a **Remove** link.
- Press **Confirm N dogs** in the bar. If the count differs from the expected
  count the tool asks once whether the number is right.
- A dog entered in two categories appears in both lists. That is correct. Check
  it in for each category it is competing in.

### 2. Draw

- Press **Run draw**. The tool shuffles the checked-in dogs at random and gives
  each a seed number. Seed 1 meets the lowest seed, seed 2 the next lowest, and
  the top seeds take the byes. The screen shows the bracket size and bye count.
- Adjust if the committee needs to (see Tweaks below).
- Press **Lock draw** and confirm. After the lock the seeding is frozen and the
  tool only records results.

### 3. Matches

- One match at a time is on the big card marked **Judging now**. The dog on the
  left is **red**. The dog on the right is **white**.
- For each judge, tap **Red** or **White** to match the paddle they hold up.
  **All three red** and **All three white** fill a unanimous decision in one
  tap. The tally updates as you go, for example "Red 2 - 1 White".
- **Record winner** lights up once two judges agree (2-0, 2-1 or 3-0). Press it.
  The winner moves into the next round and the next match comes onto the card
  by itself.
- Under the card is the **Bracket**: every round as a column, each match joined
  to the two that feed it, winners moving left to right. Finished rounds fold
  away as the night goes on, and **Show from** brings them back. Tap any match
  in the bracket to judge it out of order, or tap a decided match to correct
  it. **List by round** shows the same matches as plain lists.
- Byes need nothing done. They show as "Bye" in the bracket.
- **Manual final 8 draw (all three categories).** When 8 dogs are left,
  the quarter-final pairings come from the ball machine, not from the tool.
  A **Manual final 8 draw** panel lists the 8 dogs with 4 pairing slots.
  Pick the two dogs in each pairing the balls gave, check the panel reads
  "All 8 dogs are placed once each", and press **Confirm pairings**. The tool
  checks that all 8 dogs are used exactly once, with no dog twice and none
  missing, then builds the quarter-finals from those pairings. It can be
  changed again until a quarter-final is judged. Each set is logged.
- **Final 8 re-draw (Puppy and Show Dog only).** When 8 dogs are left, a
  **final 8** panel lists the quarter-finals with a **Re-draw the final 8**
  button. It pairs the same 8 dogs again at random and keeps every earlier
  result. It can be pressed more than once. It goes away as soon as one
  quarter-final has a recorded result. Each re-draw is logged with its seed.
  Use the manual ball draw above instead when the committee draws the final 8
  from the machine.
- When the quarter-finals are finished and checked, a **final 4** panel appears
  with a button to go to the next category. Judging for that category stops.
- When a round finishes, a backup file downloads by itself. See below.

### 4. Results

- Step **4. Results** shows the final 4 and every match with its paddle tally.
- Once the final 4 is decided and checked, press **Mark category complete**.
  This confirms the final 4 and closes the category to changes.
- The **Overall** tab has the reset buttons at the top, then the final 4 of
  each category. A final 4 shows as provisional until its category is marked
  complete.

## Tweaks before the lock

All of these are on step 2 and only work before **Lock draw**. Each one is
written to a "Changes made after the shuffle" list so the draw stays auditable.

- **Swap two dogs.** Tap one dog, tap another, press **Swap these two dogs**.
- **Move a dog.** Tap the dog, tap an "Empty slot (bye)", press **Move dog to
  the empty slot**. The dog it leaves behind gets the bye.
- **Re-draw one match.** Press **Re-draw** on the match, pick a second
  first-round match, press **Re-draw these two matches**. The dogs of both
  matches are pooled and paired again at random.
- **Full re-draw.** Shuffles every dog again with a new seed.

## Corrections after the lock

- **Wrong paddle before recording.** Tap the right paddle. Tapping a selected
  paddle again clears it.
- **Undo last result** in the bar at the top. Reopens the most recent result in
  that category and puts it back on the card. The paddles stay ticked so you
  can fix them and record again.
- **Correct a result.** Tap the decided match in the bracket (or **Correct** in
  the list). Change the paddles and press **Save correction**. If the winner changes, the new winner moves forward and any
  later result that involved the old winner is cleared, ready to be judged
  again. If the winner stays the same, nothing later is touched.
- **A dog withdraws or is absent after the lock.** Use **A dog is absent** on
  the judging card.
- Corrections stop when a category is marked complete. **Reopen category** on
  the Results step opens it again.
- To change check-in before the lock, use **Reopen check-in**. This discards
  the draw for that category. After the lock, the only way back is **Reset** on
  the Overall tab.

## Ticking the winner

The judges still hold up paddles in the ring, but the paddles are not entered.
On the judging card tick **Red wins** or **White wins**, check the name on the
red button, and press **Record winner**. Wherever this file mentions entering
paddles or a paddle tally, read it as ticking the winner. The switch is
`RECORDS_PADDLES` in `src/lib/draw.ts`.

## Round check

When the last match of a round is recorded, the judging card is replaced by
**Round complete. Check these results.** It lists every winner in that round
with a **Correct** link beside each. The next round opens only when **These are
right** is pressed. A correction that changes a winner brings the check back.
The check on the quarter-finals is the last one, and it confirms the final 4.

## If something goes wrong

The same list is on the page, under **If something goes wrong** at the foot.

- **The internet drops.** Keep going. The draw is saved on the laptop and needs
  nothing from the server. The page itself is saved on the laptop the first
  time the draw is opened, so a reload still works. If a sign-in screen appears,
  press **Open the saved draw**. With no network at all it opens by itself.
  That way in exists only for an organiser who signed in on that browser and
  has not signed out, and it only reaches the draw.
- **A dog is not in the ring.** On the judging card press **A dog is absent**
  and choose which. The other dog goes through and the result shows as "w/o"
  (walkover), with no paddles recorded. It can be undone or corrected like any
  result.
- **Something was reset or discarded by mistake.** Overall tab, **Put the draw
  back**. Whenever a change throws away a locked draw, or two or more results
  at once, the tool keeps the draw as it was just before (the last five).
- **The laptop dies.** On another laptop: sign in, open Draw, Overall, **Import
  JSON**, and pick the newest `doty-draw-2026-…json` from the first laptop's
  Downloads folder.
- **The page looks stuck.** Reload it. Nothing is lost.

## Where results are stored

- In the browser's localStorage on the machine running the draw, under the key
  `doty-draw-2026`. Every tap is saved straight away, so a refresh or a closed
  lid loses nothing.
- Nothing is written to Supabase. No table, policy or function is involved. The
  tool only reads the entry list, the same way the Entries page does.
- A copy of the entry list is kept with the draw, so check-in still works if
  the venue connection drops after the page has loaded once.
- Because the draw lives in one browser, **the JSON export is the backup**. One
  downloads automatically to the laptop's Downloads folder whenever a round
  finishes, and the bar on the Matches step shows the time of the last one.
- If the sign-in lapses or the connection drops and the entry list comes back
  empty, the list already saved on the laptop is kept.

Exports are on step 4 and on the Overall tab:

- **JSON (full backup).** Everything: check-in, seeds, shuffle seed, tweaks,
  paddles, results. On another machine, open `/admin/draw`, go to Overall,
  **Import JSON**, and confirm. The draw carries on from where it was.
- **CSV (results).** One row per match with paddles, tally and winner.
- **Spreadsheet (xlsx).** Instructions, a checklist per category, a bracket per
  category, and Results.
- **Print results.** A clean results page with the navigation and buttons
  hidden.

The exports contain exhibitor names. Keep them out of the repository.

**Reset** on the Overall tab clears one category or everything, after a confirm
step. Export the JSON first.

The shuffle seed shown on step 2 is 32 hex characters drawn from the browser's
secure random source. The same seed and the same list of dogs always produce
the same seeding, which is what makes the draw checkable afterwards.

## Spreadsheet fallback

If the app is unavailable, use `doty-draw-2026.xlsx` in the repository root.
Print it or open it in Excel.

To regenerate it (the app does not need to be running; needs Node 22.18 or
newer):

```bash
npm run draw:spreadsheet
```

It has the same eight sheets as the in-app spreadsheet export:

- **Instructions**: running order, bracket sizes, paddle rules, how to run the
  draw on paper.
- **Puppy / Neuter / Show Dog checklist**: Checked, Pedigree name, Breed, Dogs
  NZ reg, Exhibitor, Seed.
- **Puppy / Neuter / Show Dog bracket**: Match number, Round, Dog A, Dog B, one
  paddle column per judge, Winner. Bye rows are marked BYE.
- **Results**.

The script cannot read entry names, because the public key is not allowed to
read entries. The checklist sheets come out with one blank row per expected dog
(48 / 11 / 63) and the brackets show "Seed 1", "Seed 2" and so on. For a version
with the names filled in, press **Spreadsheet (xlsx)** in the app before the
show starts and keep that file on the laptop.

Running it on paper:

1. Tick the dogs present on the checklist sheet.
2. Number slips 1 to N, where N is the dogs present, and draw one per dog.
   Write it in the Seed column.
3. On the bracket sheet, each "Seed 7" is the dog that drew 7.
4. Record each judge's paddle (Red or White) and the winner. Copy each winner
   into its "Winner of match N" cell in the next round.
5. Final 8: draw the 8 remaining dogs from the ball machine and write the 4
   pairings the balls give into the Quarter-final rows, every dog used once.
   Then judge the quarter-finals. The four winners are the final 4.
5. With fewer dogs than expected, the highest seed numbers are unused and their
   opponents get byes.

A bracket built from an app backup: `node scripts/make-draw-spreadsheet.mjs
--from backup.json` writes `doty-draw-2026-from-export.xlsx`.

## Checking the bracket logic

```bash
node scripts/test-draw.mjs
```

This runs the bracket rules in `src/lib/draw.ts` with plain node: sizes and byes
for 48, 63 and 11, match counts, winners advancing, the 2-of-3 paddle rule,
corrections and tweaks.

To click through the tool with no sign-in and no real data, run `npm run dev`
and open `/scripts/draw-harness/index.html`. It loads 48 puppies, 11 neuters and
63 show dogs with made-up names. It exists only on the dev server.

## Deploying

Amplify builds and deploys on every push to the branch it watches (`main`,
unless the Amplify console says otherwise).

1. Commit the draw files and `git push`.
2. Watch the build in the Amplify console until it is green.
3. Open `https://<the site>/admin/draw` directly and sign in. The SPA rewrite
   rule from [DEPLOY.md](DEPLOY.md) is already in place, so the page loads on a
   direct visit.
4. Run a throwaway check-in and draw to confirm it works, then use **Reset
   everything** on the Overall tab before the real one.

The draw adds no database changes and no environment variables. It adds one
dependency, `xlsx`, which is loaded only when the spreadsheet button is pressed.

## Files

```
src/lib/draw.ts                     bracket rules: sizes, seeding, paddles, results (pure)
src/lib/drawStore.ts                localStorage, JSON import and export, resets
src/lib/drawExport.ts               CSV and spreadsheet rows (pure)
src/components/admin/AdminDraw.tsx  the page
src/components/admin/draw/          the four steps, match card, bracket view, results
scripts/draw-harness/               dev-only page with made-up dogs for trying the tool
scripts/make-draw-spreadsheet.mjs   spreadsheet fallback generator
scripts/test-draw.mjs               bracket checks
doty-draw-2026.xlsx                 the generated fallback file
```
