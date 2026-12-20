#!/usr/bin/env python3
"""Save same-origin copies of the live data behind the exploration pages.

    python3 scripts/refresh_data.py            # daily feeds
    python3 scripts/refresh_data.py --weekly   # also rebuild the Godzilla ONI and Hovmöller snapshots

Each page fetches its sources live first. When a source is down, slow or blocks cross-site
requests, the page falls back to the files written here, and only then to the copy embedded
in the HTML. Run by .github/workflows/refresh-data.yml; standard library only.

Writes
  assets/godzilla/nino34.json          Climate Reanalyzer daily Niño 3.4 SST (same shape the page fetches)
  assets/godzilla/crw-pacific-latest.png  NOAA Coral Reef Watch Pacific SST anomaly map
  assets/godzilla/manifest.json        dates each file above was saved
  assets/godzilla/oni.json, hovmoller.json   (--weekly, via assets/godzilla/build-data.py; on other
                                       days hovmoller.json is retried if a failed Monday left it over a week old)
  assets/godzilla/roni.json            NOAA CPC Relative Oceanic Niño Index, by season
  assets/godzilla/heat-content.json    NOAA CPC equatorial upper-300 m temperature anomaly, monthly
  assets/godzilla/sst-world.json, sst-natlan.json   Climate Reanalyzer daily SST, world and North Atlantic (trial feeds)
  assets/godzilla/t2-world.json        Climate Reanalyzer daily global air temperature (ERA5)
  assets/godzilla/feeds.json           which trial feeds answered, and from which address
  assets/measles/nndss-latest.json     CDC NNDSS weekly measles rows for this year and last (the page's query)
  assets/measles/cdc-year.json         CDC national cases by year (cdc.gov blocks cross-site requests)
  assets/measles/states-albers-10m.json  us-atlas state shapes (only if missing)

A failed source is reported and skipped; the others are still written. Exit code 1 if any failed.
Trial feeds are the exception: their addresses are not all confirmed yet, so a trial feed that
fails is recorded in feeds.json and never fails the run.
"""
import datetime as dt, json, pathlib, subprocess, sys, time, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
GOD, MEA = ROOT / "assets/godzilla", ROOT / "assets/measles"
# Climate Reanalyzer rejects requests without a browser-style User-Agent
UA = {"User-Agent": "Mozilla/5.0 (compatible; cewillis.com data refresh; +https://cewillis.com/)"}
TODAY = dt.datetime.now(dt.timezone.utc).date().isoformat()
failures = []


def get(url, retries=3, timeout=90):
    for i in range(retries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            if i == retries - 1:
                raise
            print(f"  retry {url[:70]}…: {e}", file=sys.stderr)
            time.sleep(5 * (i + 1))


def write_json(path, data):
    """Write compact JSON; return True if the content changed."""
    text = json.dumps(data, separators=(",", ":"), ensure_ascii=False)
    if path.exists() and path.read_text() == text:
        return False
    path.write_text(text)
    return True


def step(name):
    def wrap(fn):
        print(f"• {name}")
        try:
            fn()
        except Exception as e:  # noqa: BLE001
            print(f"  FAILED: {e}", file=sys.stderr)
            failures.append(name)
        return fn
    return wrap


manifest_path = GOD / "manifest.json"
manifest = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}


@step("Niño 3.4 daily SST (Climate Reanalyzer)")
def _():
    data = json.loads(get("https://climatereanalyzer.org/clim/sst_daily/json_2clim/oisst2.1_nino3.4_sst_day.json"))
    if not isinstance(data, list) or len(data) < 40:
        raise ValueError("unexpected shape")
    if write_json(GOD / "nino34.json", data) or "nino34" not in manifest:
        manifest["nino34"] = TODAY


@step("Coral Reef Watch Pacific map (NOAA)")
def _():
    png = get("https://coralreefwatch.noaa.gov/data_current/5km/v3.1-clim19912020-v1/daily/png/"
              "ct5km_ssta_v3.1-clim19912020-v1_pacific_current.png")
    if not png.startswith(b"\x89PNG") or len(png) < 100_000:
        raise ValueError("not a full PNG")
    path = GOD / "crw-pacific-latest.png"
    if not path.exists() or path.read_bytes() != png:
        path.write_bytes(png)
        manifest["crw"] = TODAY


@step("NNDSS weekly measles rows (CDC)")
def _():
    year = int(TODAY[:4])
    years = {}
    for y in (year - 1, year):
        q = urllib.parse.urlencode({
            "$select": "states,week,label,m3",
            "$where": f"year='{y}' AND starts_with(label,'Measles')",
            "$order": "week DESC", "$limit": "400"})
        rows = json.loads(get("https://data.cdc.gov/resource/x9gk-5huc.json?" + q))
        if rows:
            years[str(y)] = rows
    if not years:
        raise ValueError("no rows")
    old = json.loads((MEA / "nndss-latest.json").read_text()) if (MEA / "nndss-latest.json").exists() else {}
    if old.get("years") != years:
        write_json(MEA / "nndss-latest.json", {"generated": TODAY, "years": years})


@step("National measles cases by year (CDC)")
def _():
    data = json.loads(get("https://www.cdc.gov/wcms/vizdata/measles/MeaslesCasesYear.json"))
    # Was a bare list until Oct 2026; now {"lastUpdated": ..., "data": [...]}. Accept either.
    if isinstance(data, dict):
        data = data.get("data")
    if not isinstance(data, list) or not data:
        raise ValueError("unexpected shape")
    old = json.loads((MEA / "cdc-year.json").read_text()) if (MEA / "cdc-year.json").exists() else {}
    if old.get("data") != data:
        write_json(MEA / "cdc-year.json", {"generated": TODAY, "data": data})


@step("US state shapes (us-atlas, once)")
def _():
    path = MEA / "states-albers-10m.json"
    if not path.exists():
        path.write_bytes(get("https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-albers-10m.json"))


# ---------------------------------------------------------------- trial feeds
# Sources for figures still being built on godzilla-el-nino-next.html. Several addresses are
# guesses from the pattern of ones that work, so each feed tries its candidates in order, and a
# feed that fails is written to feeds.json instead of failing the run. Once a feed is confirmed
# and a page depends on it, move it up among the @step feeds so an outage is reported.
feeds = {}
CR = "https://climatereanalyzer.org/clim/"


def trial(key, name, urls, parse, min_rows):
    """Try each candidate address; write assets/godzilla/<key>.json from the first that parses."""
    print(f"• {name} (trial)")
    errors = []
    for url in urls:
        try:
            data = parse(get(url, retries=2, timeout=60))
            rows = data if isinstance(data, list) else data["rows"]
            if len(rows) < min_rows:
                raise ValueError(f"only {len(rows)} rows")
            write_json(GOD / f"{key}.json", data)
            feeds[key] = {"ok": True, "url": url, "rows": len(rows), "skipped": errors}
            print(f"  ok: {url}")
            return
        except Exception as e:  # noqa: BLE001
            errors.append(f"{url}: {e}")
            print(f"  no: {url}: {e}", file=sys.stderr)
    feeds[key] = {"ok": False, "errors": errors}


def parse_daily(raw):
    """Climate Reanalyzer daily series: a list of {name, data[366]} like nino34.json."""
    data = json.loads(raw)
    if not isinstance(data, list) or not all(isinstance(s, dict) and "name" in s and "data" in s for s in data):
        raise ValueError("unexpected shape")
    names = {s["name"] for s in data}
    # an older endpoint answers with series that stop years ago and a different baseline; reject it
    if TODAY[:4] not in names or "1991-2020" not in names:
        raise ValueError("stale or differently shaped series (no current year or no 1991-2020 mean)")
    return data


def parse_roni(raw):
    """CPC table: season, year, value per line (header and any extra columns tolerated)."""
    rows = []
    for ln in raw.decode("utf-8", "replace").splitlines():
        t = ln.split()
        if len(t) >= 3 and t[0].isalpha() and len(t[0]) == 3 and t[1].isdigit() and len(t[1]) == 4:
            rows.append({"season": t[0], "year": int(t[1]), "anom": float(t[-1])})
    return {"source": "NOAA Climate Prediction Center, Relative Oceanic Niño Index", "rows": rows}


def parse_heat(raw):
    """CPC table: year, month, then anomalies for 130E-80W, 160E-80W and 180W-100W."""
    rows = []
    for ln in raw.decode("utf-8", "replace").splitlines():
        t = ln.split()
        if len(t) >= 5 and t[0].isdigit() and len(t[0]) == 4 and t[1].isdigit():
            rows.append({"year": int(t[0]), "month": int(t[1]),
                         "w130e_80w": float(t[2]), "w160e_80w": float(t[3]), "w180_100w": float(t[4])})
    return {"source": "NOAA Climate Prediction Center, equatorial upper-300 m temperature anomaly (°C, 1981–2010 base)",
            "bands": {"w130e_80w": "130°E–80°W", "w160e_80w": "160°E–80°W", "w180_100w": "180°–100°W"}, "rows": rows}


# Confirmed feeds that godzilla-el-nino-next.html now draws from: a failure here is reported.
def confirmed(key, url, parse, min_rows):
    data = parse(get(url))
    rows = data if isinstance(data, list) else data["rows"]
    if len(rows) < min_rows:
        raise ValueError(f"only {len(rows)} rows")
    write_json(GOD / f"{key}.json", data)


@step("Relative Oceanic Niño Index (NOAA CPC)")
def _():
    confirmed("roni", "https://www.cpc.ncep.noaa.gov/data/indices/RONI.ascii.txt", parse_roni, 500)


@step("Equatorial upper-ocean heat content (NOAA CPC)")
def _():
    confirmed("heat-content", "https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/ocean/index/heat_content_index.txt", parse_heat, 400)


@step("World daily air temperature (Climate Reanalyzer)")
def _():
    confirmed("t2-world", CR + "t2_daily/json/era5_world_t2_day.json", parse_daily, 40)


trial("sst-world", "World daily SST (Climate Reanalyzer)",
      [CR + "sst_daily/json_2clim/oisst2.1_world2_sst_day.json",
       CR + "sst_daily/json/oisst2.1_world2_sst_day.json"], parse_daily, 40)
trial("sst-natlan", "North Atlantic daily SST (Climate Reanalyzer)",
      [CR + "sst_daily/json_2clim/oisst2.1_natlan1_sst_day.json",
       CR + "sst_daily/json_2clim/oisst2.1_natlan_sst_day.json",
       CR + "sst_daily/json_2clim/oisst2.1_natl_sst_day.json",
       CR + "sst_daily/json/oisst2.1_natlan1_sst_day.json"], parse_daily, 40)
write_json(GOD / "feeds.json", feeds)


def hovmoller_age():
    try:
        made = json.loads((GOD / "hovmoller.json").read_text())["generated"]
        return (dt.date.fromisoformat(TODAY) - dt.date.fromisoformat(made)).days
    except Exception:  # noqa: BLE001
        return 999


if "--weekly" in sys.argv:
    @step("ONI and Hovmöller snapshots (assets/godzilla/build-data.py)")
    def _():
        subprocess.run([sys.executable, str(GOD / "build-data.py")], check=True, cwd=GOD)
# Over 7 days (not 6) so Monday's daily run doesn't duplicate the weekly run 18 minutes later.
# Only with the cached baseline: without it a rebuild is ~157 ERDDAP requests, too many to try daily.
elif hovmoller_age() > 7 and (GOD / "clim-daily.json").exists():
    @step(f"Hovmöller snapshot, {hovmoller_age()} days old, retried (assets/godzilla/build-data.py --hov-only)")
    def _():
        subprocess.run([sys.executable, str(GOD / "build-data.py"), "--hov-only"], check=True, cwd=GOD)

write_json(manifest_path, manifest)
print("Done." if not failures else f"Done with failures: {', '.join(failures)}")
sys.exit(1 if failures else 0)
