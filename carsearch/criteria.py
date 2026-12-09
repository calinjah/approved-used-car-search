"""What the user is searching for: brands, models and must-haves."""

from dataclasses import dataclass, field

FUEL_TYPES = ("Petrol", "Diesel", "Hybrid", "Plug-In Hybrid", "All-Electric")
TRANSMISSIONS = ("Automatic", "Manual")


@dataclass(frozen=True)
class SearchCriteria:
    """A validated search. `models` maps a brand to model names; an empty list means any model."""

    models: dict[str, list[str]]
    max_price: int | None = None
    max_mileage: int | None = None
    min_year: int | None = None
    fuel_types: list[str] = field(default_factory=list)
    transmissions: list[str] = field(default_factory=list)

    def __post_init__(self) -> None:
        if not self.models:
            raise ValueError("Choose at least one brand.")
        for name, value in (
            ("max_price", self.max_price),
            ("max_mileage", self.max_mileage),
            ("min_year", self.min_year),
        ):
            if value is not None and value <= 0:
                raise ValueError(f"{name} must be positive, got {value}.")
        unknown_fuels = set(self.fuel_types) - set(FUEL_TYPES)
        if unknown_fuels:
            raise ValueError(f"Unknown fuel types: {sorted(unknown_fuels)}. Choose from {FUEL_TYPES}.")
        unknown_gearboxes = set(self.transmissions) - set(TRANSMISSIONS)
        if unknown_gearboxes:
            raise ValueError(f"Unknown transmissions: {sorted(unknown_gearboxes)}. Choose from {TRANSMISSIONS}.")


def parse_models(brands: list[str], model_args: list[str]) -> dict[str, list[str]]:
    models: dict[str, list[str]] = {brand: [] for brand in brands}
    for arg in model_args:
        brand, sep, model = arg.partition(":")
        if not sep or not model:
            raise ValueError(f"Model must look like Brand:Model, got {arg!r}.")
        if brand not in models:
            raise ValueError(f"Model {arg!r} names brand {brand!r}, which was not chosen.")
        models[brand].append(model)
    return models
