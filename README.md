# Approved used car search

**Open it:** https://calinjah.github.io/approved-used-car-search/

Pick brands, models and must-haves, and get the 10 best-value manufacturer-approved cars in UK stock, with a link to each car on the brand's own site.

Supported brands: **Toyota** and **Lexus** (both on Toyota Europe's used-car platform). BMW, Audi, Mercedes-Benz and Volkswagen are planned; see the [source map](https://claude.ai/artifact/HdsQUb995fqPnEmYJZbWPB) for what blocks each one today.

## How it works

It's a static page, served by GitHub Pages. Your browser calls Toyota Europe's listings API directly, and that API accepts calls from any website. There's no server and nothing to install.

- Choose brands and models from the drop-downs. When you choose a brand, the page loads that brand's models in stock, which takes a few seconds.
- Only cars in the brand's approved scheme are shown: Toyota Approved Used and Lexus SELECT.
- Results are ranked by best-buy score: the price plus £1,000 for each year of age and £800 for each 10,000 miles. Lowest wins. Up to 100 of the cheapest matching cars per brand are scored.

## Develop

Run it locally from any static file server, for example:

```
python3 -m http.server 8000
```

Then open http://127.0.0.1:8000/.

## Tests

You need Node 20 or later. There are no dependencies to install.

```
npm test
```
