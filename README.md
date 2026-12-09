# Approved used car search

Searches UK manufacturer approved-used stock and returns the top 10 listings, with a link to each car on the brand's own site.

Supported brands: **Toyota** and **Lexus** (both on Toyota Europe's used-car platform). BMW, Audi, Mercedes-Benz and Volkswagen are planned; see the [source map](https://claude.ai/artifact/HdsQUb995fqPnEmYJZbWPB) for what blocks each one today.

Python 3.11 or later, standard library only.

## Usage

### Picker page

```
python -m carsearch serve
```

Open http://127.0.0.1:8000/, tick brands, models and must-haves, and press **Find top 10**. The page loads each brand's model list from the listings API when it starts, which takes about 10 seconds.

### Command line

List the model options for a brand:

```
python -m carsearch models Toyota
```

Search, choosing brands, models and must-haves:

```
python -m carsearch search \
  --brand Toyota --brand Lexus \
  --model Toyota:RAV4 --model Lexus:NX \
  --max-price 30000 --max-mileage 40000 --min-year 2021 \
  --fuel Hybrid --transmission Automatic
```

Leave out `--model` for a brand to search all its models. Fuel options: Petrol, Diesel, Hybrid, Plug-In Hybrid, All-Electric. Transmission: Automatic, Manual.

Only cars in the brand's approved scheme are returned (Toyota Approved Used, Lexus SELECT). Results are ranked cheapest first, then by lower mileage, then newer registration.

## Tests

```
python -m unittest discover -s tests -t .
```
