
import { useEffect, useMemo, useState } from "react";

import {
  MapPin,
  ArrowLeftRight,
  Search,
  BusFront,
  Repeat,
  LoaderCircle,
  CalendarDays,
  Clock,
} from "lucide-react";

import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Popup,
  useMap,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";
import "./App.css";

const MIN_TRANSFER_MINUTES = 5;
const MAX_TRANSFER_WAIT_MINUTES = 120;

function getToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getCurrentTime() {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");

  return `${hours}:${minutes}`;
}

function timeToMinutes(value) {
  if (!value || typeof value !== "string") return NaN;

  const parts = value.split(":").map(Number);

  if (
    parts.length !== 3 ||
    parts.some((part) => !Number.isFinite(part))
  ) {
    return NaN;
  }

  const [hours, minutes, seconds] = parts;

  return hours * 60 + minutes + seconds / 60;
}

function formatMinutes(value) {
  if (!Number.isFinite(value)) return "Time unavailable";

  const totalMinutes = Math.floor(value);
  const dayOffset = Math.floor(totalMinutes / 1440);
  const minutesInDay = totalMinutes % 1440;

  const hours24 = Math.floor(minutesInDay / 60);
  const minutes = minutesInDay % 60;

  const period = hours24 >= 12 ? "PM" : "AM";
  const hours12 = hours24 % 12 || 12;

  const clock = `${hours12}:${String(minutes).padStart(2, "0")} ${period}`;

  return dayOffset > 0
    ? `${clock} (+${dayOffset} day)`
    : clock;
}

function getWeekday(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);

  const weekdays = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];

  return weekdays[date.getDay()];
}

function isServiceActive(service, dateValue) {
  if (!service || !dateValue) return false;

  const dateKey = dateValue.replaceAll("-", "");
  const weekday = getWeekday(dateValue);

  return (
    (service[weekday] === 1 || service[weekday] === "1") &&
    dateKey >= String(service.start_date || "") &&
    dateKey <= String(service.end_date || "")
  );
}

// Automatically fit the complete journey inside the map.
function MapUpdater({ points }) {
  const map = useMap();

  useEffect(() => {
    if (points && points.length > 1) {
      map.fitBounds(points, {
        padding: [35, 35],
        maxZoom: 14,
      });
    } else if (points && points.length === 1) {
      map.setView(points[0], 14);
    }
  }, [points, map]);

  return null;
}

// Interactive journey map.
function JourneyMap({ legs, stopsById }) {
  const routeColors = ["#16834a", "#e28b26"];

  const mapPoints = legs.map((leg) => {
    return (leg.mapStopIds || [])
      .map((stopId) => {
        const stop = stopsById[String(stopId)];

        if (!stop) return null;

        const lat = Number(stop.stop_lat);
        const lng = Number(stop.stop_lon);

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return null;
        }

        return {
          stopId: String(stopId),
          name: stop.stop_name,
          position: [lat, lng],
        };
      })
      .filter(Boolean);
  });

  const allPoints = mapPoints.flat();

  if (allPoints.length < 2) {
    return (
      <p className="error-message">
        Map coordinates are unavailable for this journey.
      </p>
    );
  }

  const positions = allPoints.map((point) => point.position);

  return (
    <div className="journey-map">
      <MapContainer
        center={positions[0]}
        zoom={12}
        scrollWheelZoom={false}
        style={{
          height: "350px",
          width: "100%",
          borderRadius: "12px",
        }}
      >
        <MapUpdater points={positions} />

        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {mapPoints.map((points, legIndex) => (
          <Polyline
            key={legIndex}
            positions={points.map((point) => point.position)}
            pathOptions={{
              color: routeColors[legIndex % routeColors.length],
              weight: 5,
              opacity: 0.85,
            }}
          />
        ))}

        {allPoints.map((point, index) => {
          const isFirst = index === 0;
          const isLast = index === allPoints.length - 1;

          return (
            <CircleMarker
              key={`${point.stopId}-${index}`}
              center={point.position}
              radius={isFirst || isLast ? 8 : 5}
              pathOptions={{
                color: "#ffffff",
                weight: 2,
                fillColor: isFirst
                  ? "#16834a"
                  : isLast
                    ? "#d94848"
                    : "#e28b26",
                fillOpacity: 1,
              }}
            >
              <Popup>{point.name}</Popup>
            </CircleMarker>
          );
        })}
      </MapContainer>
    </div>
  );
}

function App() {
  const [stops, setStops] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [timetable, setTimetable] = useState(null);

  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState("");

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [selectedFrom, setSelectedFrom] = useState(null);
  const [selectedTo, setSelectedTo] = useState(null);

  const [travelDate, setTravelDate] = useState(getToday);
  const [departureTime, setDepartureTime] = useState(getCurrentTime);

  const [results, setResults] = useState(null);
  const [error, setError] = useState("");

  // Load bus data.
  useEffect(() => {
    async function loadData() {
      try {
        const [
          stopsResponse,
          routesResponse,
          timetableResponse,
        ] = await Promise.all([
          fetch("/data/stops.json"),
          fetch("/data/routes.json"),
          fetch("/data/timetables.json"),
        ]);

        if (
          !stopsResponse.ok ||
          !routesResponse.ok ||
          !timetableResponse.ok
        ) {
          throw new Error(
            "Could not load bus data. Check the files inside public/data."
          );
        }

        const [
          stopsData,
          routesData,
          timetableData,
        ] = await Promise.all([
          stopsResponse.json(),
          routesResponse.json(),
          timetableResponse.json(),
        ]);

        if (
          !stopsData ||
          typeof stopsData !== "object" ||
          !Array.isArray(routesData) ||
          !timetableData ||
          typeof timetableData.routes !== "object" ||
          !timetableData.services
        ) {
          throw new Error("Unexpected JSON data format.");
        }

        const stopsArray = Object.entries(stopsData).map(
          ([id, stop]) => ({
            ...stop,
            stop_id: String(stop.stop_id ?? id),
          })
        );

        setStops(stopsArray);
        setRoutes(routesData);
        setTimetable(timetableData);
      } catch (err) {
        setDataError(err.message);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, []);

  // Stop lookup by ID.
  const stopsById = useMemo(() => {
    return Object.fromEntries(
      stops.map((stop) => [
        String(stop.stop_id),
        stop,
      ])
    );
  }, [stops]);

  // Route lookup by ID.
  const routesById = useMemo(() => {
    return Object.fromEntries(
      routes.map((route) => [
        String(route.route_id),
        route,
      ])
    );
  }, [routes]);

  // Build an index of scheduled trips serving each stop.
  const tripsByStop = useMemo(() => {
    const index = {};

    if (!timetable?.routes) return index;

    Object.entries(timetable.routes).forEach(
      ([routeId, trips]) => {
        const route = routesById[String(routeId)];

        if (!Array.isArray(trips)) return;

        trips.forEach((trip) => {
          if (!Array.isArray(trip.stops)) return;

          const tripInfo = {
            ...trip,
            routeId: String(routeId),
            routeNumber:
              route?.bus_number ||
              route?.route_short_name ||
              route?.route_name ||
              String(routeId),
            routeName:
              route?.route_name ||
              route?.route_long_name ||
              "",
          };

          trip.stops.forEach((stopTime, position) => {
            const stopId = String(stopTime.stop_id);

            if (!index[stopId]) {
              index[stopId] = [];
            }

            index[stopId].push({
              trip: tripInfo,
              position,
            });
          });
        });
      }
    );

    return index;
  }, [timetable, routesById]);

  // Stop autocomplete.
  const getSuggestions = (value) => {
    if (!value.trim()) return [];

    return stops
      .filter((stop) =>
        stop.stop_name
          ?.toLowerCase()
          .includes(value.trim().toLowerCase())
      )
      .slice(0, 7);
  };

  const chooseStop = (stop, field) => {
    if (field === "from") {
      setFrom(stop.stop_name);
      setSelectedFrom(stop);
    } else {
      setTo(stop.stop_name);
      setSelectedTo(stop);
    }

    setResults(null);
    setError("");
  };

  const swapStops = () => {
    setFrom(to);
    setTo(from);

    setSelectedFrom(selectedTo);
    setSelectedTo(selectedFrom);

    setResults(null);
    setError("");
  };

  // Check service calendar.
  const tripIsActive = (trip, date) => {
    const service = timetable?.services?.[trip.service_id];

    return isServiceActive(service, date);
  };

  // Find a destination after the boarding position.
  const findLaterStop = (trip, stopId, startPosition) => {
    return trip.stops.findIndex(
      (stop, index) =>
        index > startPosition &&
        String(stop.stop_id) === String(stopId)
    );
  };

  // Get readable intermediate stop names.
  const getIntermediateStops = (
    trip,
    startPosition,
    endPosition
  ) => {
    return trip.stops
      .slice(startPosition + 1, endPosition)
      .map(
        (stop) =>
          stopsById[String(stop.stop_id)]?.stop_name ||
          stop.stop_id
      );
  };

  // Get stop IDs for accurate map plotting.
  const getMapStopIds = (
    trip,
    startPosition,
    endPosition
  ) => {
    return trip.stops
      .slice(startPosition, endPosition + 1)
      .map((stop) => String(stop.stop_id));
  };

  // Find scheduled direct and transfer journeys.
  const planJourneys = (startId, endId) => {
    const startEntries = tripsByStop[startId] || [];

    const directOptions = [];
    const transferOptions = new Map();

    const requestedMinutes = timeToMinutes(
      `${departureTime}:00`
    );

    if (!Number.isFinite(requestedMinutes)) {
      return [];
    }

    // DIRECT JOURNEYS.
    startEntries.forEach(({ trip, position }) => {
      if (!tripIsActive(trip, travelDate)) return;

      const destinationPosition = findLaterStop(
        trip,
        endId,
        position
      );

      if (destinationPosition === -1) return;

      const boardingStop = trip.stops[position];
      const destinationStop = trip.stops[destinationPosition];

      const departure = timeToMinutes(
        boardingStop.departure_time ||
        boardingStop.arrival_time
      );

      const arrival = timeToMinutes(
        destinationStop.arrival_time ||
        destinationStop.departure_time
      );

      if (
        !Number.isFinite(departure) ||
        !Number.isFinite(arrival) ||
        departure < requestedMinutes ||
        arrival < departure
      ) {
        return;
      }

      directOptions.push({
        type: "direct",
        transfers: 0,
        departure,
        arrival,
        duration: arrival - departure,

        legs: [
          {
            routeNumber: trip.routeNumber,
            routeName: trip.routeName,

            board:
              stopsById[startId]?.stop_name || startId,

            alight:
              stopsById[endId]?.stop_name || endId,

            departure,
            arrival,

            stops: destinationPosition - position,

            viaStops: getIntermediateStops(
              trip,
              position,
              destinationPosition
            ),

            mapStopIds: getMapStopIds(
              trip,
              position,
              destinationPosition
            ),
          },
        ],
      });
    });

    // ONE-TRANSFER JOURNEYS.
    startEntries.forEach(
      ({ trip: firstTrip, position: firstPosition }) => {
        if (!tripIsActive(firstTrip, travelDate)) return;

        const firstBoardingStop =
          firstTrip.stops[firstPosition];

        const firstDeparture = timeToMinutes(
          firstBoardingStop.departure_time ||
          firstBoardingStop.arrival_time
        );

        if (
          !Number.isFinite(firstDeparture) ||
          firstDeparture < requestedMinutes
        ) {
          return;
        }

        for (
          let transferPosition = firstPosition + 1;
          transferPosition < firstTrip.stops.length;
          transferPosition++
        ) {
          const transferStopId = String(
            firstTrip.stops[transferPosition].stop_id
          );

          if (transferStopId === endId) continue;

          const firstTransferStop =
            firstTrip.stops[transferPosition];

          const firstArrival = timeToMinutes(
            firstTransferStop.arrival_time ||
            firstTransferStop.departure_time
          );

          if (
            !Number.isFinite(firstArrival) ||
            firstArrival < firstDeparture
          ) {
            continue;
          }

          const secondEntries =
            tripsByStop[transferStopId] || [];

          secondEntries.forEach(
            ({
              trip: secondTrip,
              position: secondPosition,
            }) => {
              if (
                firstTrip.trip_id === secondTrip.trip_id
              ) {
                return;
              }

              if (
                firstTrip.routeId === secondTrip.routeId
              ) {
                return;
              }

              if (!tripIsActive(secondTrip, travelDate)) {
                return;
              }

              const finalPosition = findLaterStop(
                secondTrip,
                endId,
                secondPosition
              );

              if (finalPosition === -1) return;

              const secondBoardingStop =
                secondTrip.stops[secondPosition];

              const finalStop =
                secondTrip.stops[finalPosition];

              const secondDeparture = timeToMinutes(
                secondBoardingStop.departure_time ||
                secondBoardingStop.arrival_time
              );

              const finalArrival = timeToMinutes(
                finalStop.arrival_time ||
                finalStop.departure_time
              );

              const transferWait =
                secondDeparture - firstArrival;

              if (
                !Number.isFinite(secondDeparture) ||
                !Number.isFinite(finalArrival) ||
                transferWait < MIN_TRANSFER_MINUTES ||
                transferWait > MAX_TRANSFER_WAIT_MINUTES ||
                finalArrival < secondDeparture
              ) {
                return;
              }

              const key = [
                firstTrip.routeId,
                firstTrip.trip_id,
                secondTrip.routeId,
                secondTrip.trip_id,
                transferStopId,
              ].join("-");

              const option = {
                type: "transfer",
                transfers: 1,
                departure: firstDeparture,
                arrival: finalArrival,
                duration: finalArrival - firstDeparture,
                transferWait,

                transferStop:
                  stopsById[transferStopId]?.stop_name ||
                  transferStopId,

                legs: [
                  {
                    routeNumber: firstTrip.routeNumber,
                    routeName: firstTrip.routeName,

                    board:
                      stopsById[startId]?.stop_name ||
                      startId,

                    alight:
                      stopsById[transferStopId]?.stop_name ||
                      transferStopId,

                    departure: firstDeparture,
                    arrival: firstArrival,

                    stops:
                      transferPosition - firstPosition,

                    viaStops: getIntermediateStops(
                      firstTrip,
                      firstPosition,
                      transferPosition
                    ),

                    mapStopIds: getMapStopIds(
                      firstTrip,
                      firstPosition,
                      transferPosition
                    ),
                  },

                  {
                    routeNumber: secondTrip.routeNumber,
                    routeName: secondTrip.routeName,

                    board:
                      stopsById[transferStopId]?.stop_name ||
                      transferStopId,

                    alight:
                      stopsById[endId]?.stop_name ||
                      endId,

                    departure: secondDeparture,
                    arrival: finalArrival,

                    stops:
                      finalPosition - secondPosition,

                    viaStops: getIntermediateStops(
                      secondTrip,
                      secondPosition,
                      finalPosition
                    ),

                    mapStopIds: getMapStopIds(
                      secondTrip,
                      secondPosition,
                      finalPosition
                    ),
                  },
                ],
              };

              if (!transferOptions.has(key)) {
                transferOptions.set(key, option);
              }
            }
          );
        }
      }
    );

    // Sort by earliest arrival.
    return [...directOptions, ...transferOptions.values()]
      .sort(
        (a, b) =>
          a.arrival - b.arrival ||
          a.transfers - b.transfers
      )
      .slice(0, 10);
  };

  // Search button.
  const findBuses = () => {
    setError("");
    setResults(null);

    if (!selectedFrom || !selectedTo) {
      setError(
        "Please select both stops from the suggestions."
      );
      return;
    }

    if (
      String(selectedFrom.stop_id) ===
      String(selectedTo.stop_id)
    ) {
      setError("Please select two different stops.");
      return;
    }

    if (!travelDate || !departureTime) {
      setError(
        "Please select a travel date and departure time."
      );
      return;
    }

    const journeys = planJourneys(
      String(selectedFrom.stop_id),
      String(selectedTo.stop_id)
    );

    setResults(journeys);
  };

  const totalTrips = timetable
    ? Object.values(timetable.routes).reduce(
        (total, trips) =>
          total +
          (Array.isArray(trips) ? trips.length : 0),
        0
      )
    : 0;

  return (
    <div className="app">
      <header className="header">
        <div className="brand">
          <BusFront size={28} />
          <span>RouteWise</span>
        </div>

        <span className="city">CHENNAI</span>
      </header>

      <main className="main">
        <p className="eyebrow">
          CHENNAI BUS NAVIGATOR
        </p>

        <h1>
          Where do you
          <br />
          want to go?
        </h1>

        <p className="subtitle">
          Find your bus journey across Chennai.
        </p>

        <section className="search-card">
          <label htmlFor="from">FROM</label>

          <div className="input-wrap">
            <MapPin size={20} />

            <input
              id="from"
              placeholder="Enter starting stop"
              value={from}
              autoComplete="off"
              onChange={(e) => {
                setFrom(e.target.value);
                setSelectedFrom(null);
                setResults(null);
                setError("");
              }}
            />
          </div>

          {from && !selectedFrom && (
            <div className="suggestions">
              {getSuggestions(from).map((stop) => (
                <button
                  type="button"
                  key={stop.stop_id}
                  onClick={() => chooseStop(stop, "from")}
                >
                  <MapPin size={15} />
                  {stop.stop_name}
                </button>
              ))}

              {getSuggestions(from).length === 0 && (
                <p className="no-suggestion">
                  No matching stops found.
                </p>
              )}
            </div>
          )}

          <button
            type="button"
            className="swap"
            onClick={swapStops}
            aria-label="Swap starting point and destination"
          >
            <ArrowLeftRight size={20} />
          </button>

          <label htmlFor="to">TO</label>

          <div className="input-wrap">
            <MapPin size={20} />

            <input
              id="to"
              placeholder="Enter destination stop"
              value={to}
              autoComplete="off"
              onChange={(e) => {
                setTo(e.target.value);
                setSelectedTo(null);
                setResults(null);
                setError("");
              }}
            />
          </div>

          {to && !selectedTo && (
            <div className="suggestions">
              {getSuggestions(to).map((stop) => (
                <button
                  type="button"
                  key={stop.stop_id}
                  onClick={() => chooseStop(stop, "to")}
                >
                  <MapPin size={15} />
                  {stop.stop_name}
                </button>
              ))}

              {getSuggestions(to).length === 0 && (
                <p className="no-suggestion">
                  No matching stops found.
                </p>
              )}
            </div>
          )}

          <div className="schedule-fields">
            <div className="schedule-field">
              <label htmlFor="travel-date">
                <CalendarDays size={15} />
                TRAVEL DATE
              </label>

              <input
                id="travel-date"
                type="date"
                value={travelDate}
                onChange={(e) => {
                  setTravelDate(e.target.value);
                  setResults(null);
                  setError("");
                }}
              />
            </div>

            <div className="schedule-field">
              <label htmlFor="departure-time">
                <Clock size={15} />
                DEPART AFTER
              </label>

              <input
                id="departure-time"
                type="time"
                value={departureTime}
                onChange={(e) => {
                  setDepartureTime(e.target.value);
                  setResults(null);
                  setError("");
                }}
              />
            </div>
          </div>

          <button
            type="button"
            className="search-button"
            onClick={findBuses}
            disabled={loading || !!dataError}
          >
            <Search size={19} />
            Find buses
          </button>

          {loading && (
            <p className="data-note">
              <LoaderCircle
                size={14}
                className="spinner"
              />
              Loading Chennai bus data...
            </p>
          )}

          {!loading && !dataError && (
            <p className="data-note">
              {stops.length} stops · {routes.length} routes ·{" "}
              {totalTrips.toLocaleString()} scheduled trips loaded
            </p>
          )}

          {dataError && (
            <p className="error-message">
              {dataError}
            </p>
          )}

          {error && (
            <p className="error-message">
              {error}
            </p>
          )}
        </section>

        {results !== null && (
          <section className="results">
            <h2 className="results-title">
              Journey results
            </h2>

            {results.length === 0 ? (
              <div className="no-results">
                <BusFront size={28} />

                <p>
                  No scheduled direct or one-transfer journey
                  was found for this date and departure time.
                </p>

                <p>
                  Try an earlier departure time or different stops.
                </p>
              </div>
            ) : (
              <>
                <p className="result-count">
                  {results.length} scheduled journey options found
                </p>

                {results.map((option, index) => (
                  <article
                    className="journey-card"
                    key={`${option.type}-${index}`}
                  >
                    <div className="journey-head">
                      <span className={`badge ${option.type}`}>
                        {option.type === "direct"
                          ? "Direct bus"
                          : "1 transfer"}
                      </span>

                      <span className="journey-time">
                        {formatMinutes(option.departure)} –{" "}
                        {formatMinutes(option.arrival)}
                      </span>
                    </div>

                    <p className="schedule-duration">
                      Scheduled journey:{" "}
                      {Math.round(option.duration)} minutes
                    </p>

                    {option.legs.map((leg, legIndex) => (
                      <div key={legIndex}>
                        <div className="leg">
                          <span className="bus-number">
                            {leg.routeNumber}
                          </span>

                          <div className="leg-text">
                            <p>
                              Board at{" "}
                              <strong>{leg.board}</strong>
                            </p>

                            <p>
                              Get off at{" "}
                              <strong>{leg.alight}</strong>
                            </p>

                            <span className="muted">
                              {leg.stops} stops
                            </span>

                            {leg.viaStops?.length > 0 && (
                              <details className="stop-details">
                                <summary>
                                  View intermediate stops
                                </summary>

                                <ol>
                                  {leg.viaStops.map(
                                    (stopName, stopIndex) => (
                                      <li key={stopIndex}>
                                        {stopName}
                                      </li>
                                    )
                                  )}
                                </ol>
                              </details>
                            )}

                            <div className="leg-schedule">
                              <span>
                                <Clock size={13} />
                                Departs:{" "}
                                {formatMinutes(leg.departure)}
                              </span>

                              <span>
                                <Clock size={13} />
                                Arrives:{" "}
                                {formatMinutes(leg.arrival)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {legIndex < option.legs.length - 1 && (
                          <div className="transfer-note">
                            <Repeat size={15} />
                            Change buses at {leg.alight}
                            {" · "}
                            Wait{" "}
                            {Math.round(option.transferWait)} min
                            {" · "}
                            Next bus at{" "}
                            {formatMinutes(
                              option.legs[1].departure
                            )}
                          </div>
                        )}
                      </div>
                    ))}

                    <details className="map-details">
                      <summary>
                        View journey on map
                      </summary>

                      <JourneyMap
                        legs={option.legs}
                        stopsById={stopsById}
                      />
                    </details>
                  </article>
                ))}

                <p className="estimate-note">
                  Timings are based on the available
                  community-sourced MTC timetable. They are
                  scheduled times, not live bus locations or
                  real-time arrival predictions. Service
                  exceptions and holiday changes may not be
                  reflected.
                </p>
              </>
            )}
          </section>
        )}

        <p className="footer-note">
          Transit data: UngalSoththu / ChennaiGTFS.
          Community-sourced static MTC timetable.
          RouteWise is an independent project and is not
          affiliated with or endorsed by MTC.
        </p>
      </main>
    </div>
  );
}

export default App;
