---
paper_id: demo-dinner-at-seven
---

# Dinner at 7

Four friends are coming over. Check the [[Grocery List - README Demo|grocery list]] before you leave the store.

## Before the guests arrive

<!-- math-range:start MGP-DINNER-COOK -->

Cook pasta ^dinner-cook

Boil the pasta and toss it with tomatoes and fresh basil.

<!-- math-range:end MGP-DINNER-COOK {"v":1,"kind":"task","anchor":"dinner-cook"} -->

<!-- math-range:start MGP-DINNER-TABLE -->

Set the table ^dinner-table

Put out plates, forks and water glasses while the pasta cooks.

<!-- math-range:end MGP-DINNER-TABLE {"v":1,"kind":"task","anchor":"dinner-table"} -->

<!-- math-range:start MGP-DINNER-MUSIC -->

Pick a playlist ^dinner-music

Choose a few songs if there's time. Dinner can start without music.

<!-- math-range:end MGP-DINNER-MUSIC {"v":1,"kind":"task","anchor":"dinner-music"} -->

<!-- math-range:start MGP-DINNER-SERVE -->

Serve dinner ^dinner-serve

Wait until the pasta is ready and the table is set. For the recipe, see [[#^dinner-cook|Cook pasta]].

<!-- math-range:end MGP-DINNER-SERVE {"v":1,"kind":"task","anchor":"dinner-serve","depends_on":["MGP-DINNER-COOK","MGP-DINNER-TABLE"],"related_to":["MGP-DINNER-MUSIC@note"]} -->

## Try it

Run **Open current note graph** from the command palette and select **Serve dinner**. Which two tasks would hold up dinner? Which one can you skip?

The two solid arrows point from the required tasks to **Serve dinner**. The dashed line connects **Pick a playlist** without making it a prerequisite. The grocery list is an ordinary note link, not a fifth task.
