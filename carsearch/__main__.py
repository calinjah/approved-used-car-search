"""Command line: list model options, search and print the top 10, or serve the picker page."""

import argparse
import sys

from carsearch import search as search_module
from carsearch import web
from carsearch.criteria import FUEL_TYPES, TRANSMISSIONS, SearchCriteria, parse_models
from carsearch.listing import Listing


def format_listing(rank: int, listing: Listing) -> str:
    return (
        f"{rank:>2}. {listing.brand} {listing.model} {listing.version}\n"
        f"    £{listing.price_gbp:,} · {listing.mileage_miles:,} miles · registered {listing.registration_date:%b %Y}"
        f" · {listing.fuel_type} · {listing.transmission}\n"
        f"    {listing.dealer_name}, {listing.dealer_town} {listing.dealer_postcode}\n"
        f"    {listing.url}"
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="carsearch", description="Search UK manufacturer approved-used cars.")
    commands = parser.add_subparsers(dest="command", required=True)

    models = commands.add_parser("models", help="List the model options for a brand.")
    models.add_argument("brand", choices=search_module.supported_brands())

    find = commands.add_parser("search", help="Print the top 10 approved listings.")
    find.add_argument("--brand", action="append", required=True, choices=search_module.supported_brands())
    find.add_argument("--model", action="append", default=[], help="Brand:Model, e.g. Toyota:RAV4. Repeatable.")
    find.add_argument("--max-price", type=int)
    find.add_argument("--max-mileage", type=int)
    find.add_argument("--min-year", type=int)
    find.add_argument("--fuel", action="append", default=[], choices=FUEL_TYPES)
    find.add_argument("--transmission", action="append", default=[], choices=TRANSMISSIONS)

    serve = commands.add_parser("serve", help="Serve the picker page.")
    serve.add_argument("--host", default="127.0.0.1")
    serve.add_argument("--port", type=int, default=8000)
    return parser


def main(argv: list[str]) -> int:
    args = build_parser().parse_args(argv)
    if args.command == "models":
        for name in sorted(search_module.fetch_model_options([args.brand])[args.brand]):
            print(name)
        return 0
    if args.command == "serve":
        web.serve(args.host, args.port)
        return 0

    criteria = SearchCriteria(
        models=parse_models(args.brand, args.model),
        max_price=args.max_price,
        max_mileage=args.max_mileage,
        min_year=args.min_year,
        fuel_types=args.fuel,
        transmissions=args.transmission,
    )
    model_options = search_module.fetch_model_options([b for b, models in criteria.models.items() if models])
    results = search_module.search(criteria, model_options)
    if not results:
        print("No approved listings match.")
    for rank, listing in enumerate(results, start=1):
        print(format_listing(rank, listing))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
