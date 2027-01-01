# The quality bar

Read this before the first artboard of a new canvas or a new look. A design system, brand or existing design wins
over every number here. The person's words win over all of it.

## Plan before markup

Settle these in a few lines, in your head or your reply, never on the artboard:

- Who looks at this screen, and the one thing they came to do. That thing is the largest or strongest element.
- What else is on it, ranked. Cut what ranks nowhere.
- The grid: columns, gutter, page margin, and the edges everything lines up on.
- The type scale, the spacing steps, the color roles and one radius. Every value on the artboard comes from these.
- One idea that belongs to this subject (its material, its data, its way of working). Without one, any product
  could wear the design.

## Numbers that work

| | Phone (390) | App or dashboard (1440) | Landing page (1280) |
|---|---|---|---|
| Largest text | 28–34 | 22–28 | 56–80 |
| Section heading | 20–22 | 15–18 | 32–48 |
| Body | 15–17 | 13–14 | 17–19 |
| Smallest | 12 | 12 | 13 |
| Page margin | 16–24 | 24–32 | 64–96 |
| Between sections | 24–32 | 24 | 96–128 |

- Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Space inside a group is smaller than space around it.
- At most 5 sizes and 3 weights on a screen. Neighbouring levels differ clearly: 14 against 15 reads as a mistake.
- Color by role: ground, surface, border, strong text, quiet text, one accent, and status colors only where there
  is a status. The accent marks the primary action and the current place, not decoration.
- Neutrals carry a slight tint of the same hue as the accent or the ground.
- Separate with space first, then a 1px border, then a surface tone, then a shadow. One of them at a time.
- A nested corner's radius is the outer radius minus the gap.
- Icons: one set, one size per context, one stroke width, aligned to the text beside them.

## Content

- Write the words a real product would show: specific names, dates and amounts of uneven length, that agree with
  each other (a total is the sum of its rows, a time list is in order).
- Sample data inside an app screen is expected. A claim about the person's own business (price, customer count,
  testimonial) stays a marked placeholder.
- Buttons say what happens ("Book appointment"), not "Submit" or "Learn more".

## Pictures and decoration

- Show the thing itself: the product, its package, the real screen, the person's data. A mascot, a cartoon or a
  landscape that could sit on any other product is filler; leave it out unless the brand has one.
- A slogan band, numbered circles and icons in tinted squares add nothing the text does not say. Use a shape only
  when it carries information.
- When you cannot make a good picture, set the type large and give it room.

## By surface

- **App screen, dashboard:** a working tool, not a poster. Navigation, a title with its main action, then the
  data itself. Tables and lists before cards. Do not open with a row of big-number tiles unless those numbers
  drive a decision. Numbers right-aligned with `tabular-nums`. Show the states that exist: selected, current,
  overdue, empty. Fill the frame with useful density, not larger boxes.
- **Phone:** one column, one primary action in thumb reach, a bottom bar with 3–5 places when the app has places,
  rows of 56px or more, nothing important under the home indicator (34px).
- **Landing page:** the first 800px say what it is, for whom and what to do, with the thing itself shown. Each
  section after it has a different shape from the one before; three equal cards in a row, again and again, is the
  generic page. One primary button style, and the same action at the end.

## Look at it, then fix it

Source review misses what eyes catch. Get a picture of each artboard at full size: a picture or screenshot tool of
yours, or your browser on the editor's URL with `#preview-<name>`. Then judge it as a strict reviewer would:

1. Blur your eyes. Is the first thing you see the one thing from the plan?
2. Follow the left edges and baselines. Does anything sit a few pixels off?
3. Is the space even where it should be, and unequal where groups differ? Any hole or crowded corner?
4. Any lone word on a heading's last line, wrapped button label, clipped or overlapping text, squeezed image?
5. Is quiet text still easy to read? Is the accent used in more than its role?
6. Could this be any other product? Cards inside cards, gradient washes, icons in tinted squares and centered
   everything are the usual tells. A cartoon, mascot or scenery that carries no information: delete it.

Name the three worst faults, fix them, and take the picture again. Two rounds are enough. If you cannot get a
picture, use `checking.md`.
