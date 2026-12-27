# Eight shifts at Capy Casino

Open **Labor** below the balance on the floor or at a table. Choose a job,
then **Play**. Each shift runs for 120 seconds. Each of the twelve rounds
has two marks. Assist pays the same wage. **Options** changes the text
size and the side of the Pause button and bike bell.

![All eight illustrated jobs on the Labor board](board.jpg)

| [Griddle Stack](../../../docs/labor-griddle-stack.md) | [Bento by Bike](../../../docs/labor-bento-by-bike.md) |
| --- | --- |
| ![Griddle Stack during play](griddle-stack.jpg)<br>Catch both layers on the dashed line. An adjacent lane also counts with Assist. | ![Bento by Bike during play](bento-by-bike.jpg)<br>Avoid the handcart and ring at the awning on the delivery slip. |

| [Mop Sweep](../../../docs/labor-mop-sweep.md) | [Stem Trim](../../../docs/labor-stem-trim.md) |
| --- | --- |
| ![Mop Sweep during play](mop-sweep.jpg)<br>Start at the mop handle and clear both hatched patches. Lift to cross the mat. | ![Stem Trim during play](stem-trim.jpg)<br>Close the shears where the ribbon meets the line. Each bouquet needs two cuts. |

| [Parcel Post](../../../docs/labor-parcel-post.md) | [Sock Hop](../../../docs/labor-sock-hop.md) |
| --- | --- |
| ![Parcel Post during play](parcel-post.jpg)<br>Match the stamp with a chute. Later rounds rotate the three destinations. | ![Sock Hop during play](sock-hop.jpg)<br>Match the cuff pattern and peg the pair. Similar patterns appear together later. |

| [Shelf Shuffle](../../../docs/labor-shelf-shuffle.md) | [Seedling Squad](../../../docs/labor-seedling-squad.md) |
| --- | --- |
| ![Shelf Shuffle during play](shelf-shuffle.jpg)<br>Return each book between the two correct numbers. Assist enlarges the neighboring spines. | ![Seedling Squad during play](seedling-squad.jpg)<br>Release the watering can inside the marked band. Tap-to-pour works with Space too. |

## Pay and return

Holly completed all 96 orders without assists on the normal browser clock.
The eight S wages added 8,000 CB$ to the opening balance. The saved
Gazette and best score both read 108,000 CB$ after reload.

| Rank after one shift | Back at the machine in a separate run |
| --- | --- |
| ![Seedling Squad paid 1,000 CB$ for 24 marks](rank-s.jpg) | ![The original card remains held after a paid shift](time-phone-seated-return.jpg) |

| At the teller after eight shifts | After confirmation |
| --- | --- |
| ![Balance and debt at the cashier](cashier-review.jpg) | ![Capy Gazette final score and local best](gazette.jpg) |

## Reproduce the views

Run `npm run build` and `npm run preview -- --host 127.0.0.1 --port 4188`.
From a second terminal, run `node tools/engine/labor-performance.mjs`.
It visits each job from the board with seed Clementine, checks the selected
sprite sheet and music cue, and writes screenshots and timing data under
`/tmp/capy-shift-performance`. The first order depends on the tick when
the shift starts. The two screens in the final row use seed Meadow.

All captures are unedited. The board and work scenes use Chromium's
844×390 Phone viewport on Apple M5 Metal. The [test record](../../../docs/tasks/M4-2.md)
covers Desktop and Low, wage and save checks, and the remaining physical
device work. [Concourse views](../concourse/README.md) compare both
cashier areas with the earlier floor.
