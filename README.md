# RouteWise – Chennai Bus Navigator

**A bus journey planner for Chennai, built using React, JavaScript and community-sourced GTFS data.**

RouteWise helps users find bus journeys between stops in Chennai. It supports direct journeys and journeys requiring one transfer, with scheduled departure and arrival times, intermediate stops and interactive map visualizations.

## Features

- **Stop Search:** Search for origin and destination stops using autocomplete suggestions.
- **Direct Journey Planning:** Find buses that connect the selected stops directly.
- **One-Transfer Journey Planning:** Find journeys involving one change of bus.
- **Scheduled Timings:** View departure and arrival times based on the selected date and time.
- **Transfer Details:** View the transfer stop and waiting time between buses.
- **Intermediate Stops:** Expand journey details to explore stops along each bus leg.
- **Interactive Maps:** Visualize the journey and its stops on a map.
- **Date and Time Selection:** Search for journeys using a selected departure date and time.

## Technology Stack

| Technology | Purpose |
|---|---|
| React | Frontend user interface |
| JavaScript | Journey-planning logic |
| Vite | Development environment |
| Leaflet | Interactive maps |
| React Leaflet | Map integration with React |
| OpenStreetMap | Map tiles |
| Lucide React | Interface icons |
| Python | GTFS data preprocessing |

## How It Works

1. Chennai transit data is obtained from the community-maintained ChennaiGTFS repository.
2. Python scripts process the original GTFS files.
3. A selected set of 40 bus routes and their associated stops is prepared for the application.
4. Scheduled trip information is processed into JSON files.
5. The React application loads the route, stop and timetable data.
6. The journey planner searches for direct journeys by checking stop order within scheduled trips.
7. If a direct journey is unavailable, it searches for possible one-transfer combinations.
8. Results are displayed with scheduled timings, transfer information, intermediate stops and map visualizations.

## Project Structure

```text
routewise/
├── public/
│   └── data/
│       ├── routes.json
│       ├── stops.json
│       └── timetables.json
├── src/
│   ├── App.jsx
│   ├── App.css
│   └── ...
├── package.json
└── README.md
```

## Getting Started

### Prerequisites

- Node.js
- npm

### Installation

Clone or download the repository and open a terminal in the `routewise` directory.

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL shown in the terminal, usually:

```text
http://localhost:5173/
```

## Data Source and Attribution

RouteWise uses community-sourced Chennai transit data from:

[UngalSoththu / ChennaiGTFS](https://github.com/ungalsoththu/ChennaiGTFS)

The original dataset repository provides MTC bus, CMRL Metro and Southern Railway GTFS feeds.

RouteWise currently uses a selected subset of MTC bus routes and associated scheduled timetable data.

Map tiles are provided by [OpenStreetMap](https://www.openstreetmap.org/). Map attribution is displayed in the application.

## Limitations

- RouteWise currently uses static timetable data and does not provide live bus tracking.
- Bus locations are not received from live GPS devices.
- Timetable information may not reflect the latest operational changes.
- Special-day and holiday exceptions may not be reflected in the available MTC timetable.
- The application currently supports direct journeys and journeys involving one transfer.
- Map lines visualize the sequence of stops and are not guaranteed to follow the exact roads travelled by buses.

## Future Scope

- Live bus location tracking using GPS-enabled devices.
- Real-time data communication using MQTT.
- Expanded multimodal journey planning.
- Improved route visualization using road geometry.
- More comprehensive timetable and service-exception support.

## Acknowledgements

- UngalSoththu / ChennaiGTFS for community-sourced transit data.
- OpenStreetMap contributors for map data.
- The open-source developers of React, Vite, Leaflet and related libraries.

## Project Information

RouteWise is an independent hackathon prototype. It is not affiliated with or endorsed by the Metropolitan Transport Corporation (MTC), Chennai.