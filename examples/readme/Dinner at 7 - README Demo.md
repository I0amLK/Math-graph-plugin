---
paper_id: demo-dinner-at-seven
---

# Dinner at 7

Friends are coming over at seven. What needs to happen before we can serve? Keep the [[Grocery List - README Demo|grocery list]] nearby.

## Buy groceries

Pick up pasta, tomatoes, and basil before heading home.

```math-dependency
id: MGP-DINNER-BUY
title: Buy groceries
kind: task
```

## Prep ingredients

Wash the basil and chop the tomatoes once the groceries are home.

```math-dependency
id: MGP-DINNER-PREP
title: Prep ingredients
kind: task
depends_on: [MGP-DINNER-BUY]
```

## Cook dinner

Cook the pasta and make the sauce once the ingredients are prepped.

```math-dependency
id: MGP-DINNER-COOK
title: Cook dinner
kind: task
depends_on: [MGP-DINNER-PREP]
```

## Set the table

Put out plates and glasses while the pasta cooks. This task can run in parallel.

```math-dependency
id: MGP-DINNER-TABLE
title: Set the table
kind: task
```

## Serve dinner

Serve when the food is ready and the table is set. The playlist is nice to have, but we can eat without it.

```math-dependency
id: MGP-DINNER-SERVE
title: Serve dinner
kind: milestone
depends_on: [MGP-DINNER-COOK, MGP-DINNER-TABLE]
related_to: [MGP-DINNER-MUSIC@note]
```

## Pick a playlist

Queue something quiet if there is time. It does not affect when dinner can be served.

```math-dependency
id: MGP-DINNER-MUSIC
title: Pick a playlist
kind: extra
```
