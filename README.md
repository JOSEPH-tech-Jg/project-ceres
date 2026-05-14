# Project Ceres Edge Node Logger

An offline-first, mobile-optimized Progressive Web Application (PWA) built for edge workers to log food supplies in fields, warehouses, or disaster zones with zero internet connectivity.

## Features

- **Offline-First Architecture**: Full functionality without internet connection using IndexedDB
- **Automatic Sync**: Queue-based synchronization that automatically syncs when connection is restored
- **Mobile-Optimized UI**: Large tap targets, high contrast, and responsive design for field use
- **Geolocation Support**: Automatic location capture with accuracy indicators
- **PWA Capabilities**: Installable on mobile devices with background sync support
- **Real-time Status**: Visual indicators for sync status and network connectivity

## Tech Stack

- **React 19+**: Modern React with concurrent features
- **TypeScript**: Strict mode for type safety
- **Vite**: Fast build tool and development server
- **Tailwind CSS**: Utility-first CSS framework for responsive design
- **Workbox**: Service worker library for PWA capabilities
- **IndexedDB (via idb)**: Browser-native offline storage
- **Service Workers**: NetworkFirst for API, CacheFirst for static assets

## Prerequisites

- Node.js 20+ 
- npm 10+ or yarn 1.22+

## Installation

```bash
# Install dependencies
npm install

# Copy environment configuration
cp .env.example .env

# Start development server
npm run dev
```

## Build for Production

```bash
# Build the application
npm run build

# Preview production build
npm run preview
```

## Project Structure

```
frontend/
├── public/
│   └── sw.js                 # Service worker with Workbox strategies
├── src/
│   ├── components/
│   │   └── SupplyForm.tsx   # Mobile-optimized logging form
│   ├── hooks/
│   │   └── useSyncEngine.ts # Background sync engine hook
│   ├── utils/
│   │   └── db.ts            # IndexedDB utility with idb
│   ├── App.tsx              # Root component with dashboard layout
│   ├── main.tsx             # Application entry point
│   ├── registerSW.ts        # Service worker registration
│   └── index.css            # Tailwind CSS imports
├── index.html               # HTML entry point
├── vite.config.ts           # Vite configuration with PWA plugin
├── tailwind.config.js       # Tailwind CSS configuration
├── tsconfig.json            # TypeScript configuration
└── package.json             # Dependencies and scripts
```

## API Integration

The frontend integrates with the Project Ceres backend API:

- **POST /api/v1/ingest/inventory**: Submit food supply data
- **POST /api/v1/ingest/bulk**: Bulk submit multiple supplies
- **GET /health**: Health check endpoint

Configure the API base URL in `.env`:

```env
VITE_API_BASE_URL=http://localhost:3000
```

## Offline Architecture

### IndexedDB Schema

The application uses two IndexedDB object stores:

1. **supplies**: Stores supply records
   - Key: `id` (UUID)
   - Indexes: `syncStatus`, `createdAt`, `itemType`

2. **syncQueue**: Stores mutation operations for sync
   - Key: `id` (UUID)
   - Indexes: `timestamp`, `status`

### Sync Strategy

1. When offline, mutations are stored in IndexedDB with status `pending`
2. When online, the sync engine processes queued mutations sequentially
3. Successful mutations are removed from the queue
4. Failed mutations are retried up to 3 times with exponential backoff
5. Supply records are updated to `synced` status upon successful sync

### Service Worker Caching

- **API Routes**: NetworkFirst strategy (5-minute cache)
- **Static Assets**: CacheFirst strategy (7-day cache)
- **Images**: CacheFirst strategy (30-day cache)

## Development

### Type Checking

```bash
npm run type-check
```

### Linting

```bash
npm run lint
```

### Testing

The application is designed for manual testing in field conditions:

1. **Offline Testing**: Disable network and verify form submissions work
2. **Sync Testing**: Re-enable network and verify automatic sync
3. **Mobile Testing**: Test on various mobile devices and screen sizes
4. **PWA Testing**: Install as PWA and test offline functionality

## Deployment

### Docker Deployment

```bash
# Build Docker image
docker build -t ceres-logger:latest .

# Run container
docker run -p 5173:5173 ceres-logger:latest
```

### Static Hosting

The production build outputs to `dist/` and can be hosted on any static hosting service:

- Netlify
- Vercel
- AWS S3 + CloudFront
- GitHub Pages

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_BASE_URL` | Backend API URL | `http://localhost:3000` |
| `VITE_APP_NAME` | Application name | `Project Ceres Edge Logger` |
| `VITE_APP_VERSION` | Application version | `1.0.0` |
| `VITE_ENABLE_GEOLOCATION` | Enable geolocation | `true` |
| `VITE_ENABLE_DEBUG_LOGGING` | Enable debug logging | `false` |

## Browser Support

- Chrome/Edge 90+
- Firefox 88+
- Safari 14+
- iOS Safari 14+
- Android Chrome 90+

## Troubleshooting

### Service Worker Not Registering

1. Check browser console for errors
2. Ensure serving over HTTPS (or localhost for development)
3. Clear browser cache and reload

### Sync Not Working

1. Verify API base URL is correct
2. Check network connectivity
3. Review sync errors in the UI
4. Check browser console for detailed error logs

### IndexedDB Issues

1. Clear browser data for the application
2. Check browser compatibility
3. Verify storage quota is not exceeded

## Security Considerations

- All API communication uses HTTPS in production
- Sensitive data is not stored in localStorage
- Geolocation data is anonymized before transmission
- Service worker scope is restricted to application origin

## Performance Optimization

- Code splitting for vendor bundles
- Lazy loading of components
- Image optimization and lazy loading
- Service worker caching for static assets
- IndexedDB for efficient offline storage

## Contributing

1. Follow the existing code style
2. Add type annotations for all new code
3. Test offline functionality
4. Update documentation as needed

## License

MIT License - see LICENSE file for details

## Support

For issues and questions:
- GitHub Issues: [project-ceres/issues]
- Documentation: [project-ceres/docs]




Project Ceres
Project Ceres is a decentralized, offline-first, event-driven hyper-local food logistical routing system designed to eradicate food insecurity through intelligent routing and spoilage prediction.

Core Purpose
The system converts private enterprise inventory records (from SAP/Oracle webhooks) into privacy-scrubbed, public-facing geo-JSON data payloads using the Open-Food Protocol. It then uses predictive routing algorithms to minimize food waste by optimizing distribution routes based on real-time spoilage risk calculations.

Key Features
Open-Food Protocol

Masks corporate identifiers while preserving essential food metrics
Converts precise coordinates to 6-character geohashes (~1.2km resolution) for privacy
Standardizes JSON payloads for interoperability
Predictive Routing Engine

Calculates spoilage risk using modified Arrhenius equation (temperature, batch age, transit time)
Dynamically re-routes when spoilage risk exceeds threshold (default: 70%)
Intelligently splits large quantities for distributed routing
Handles network partitions with recursive fallback
Offline-First Operations

PWA support for edge node caching
Redis-based caching for intermittent connectivity
Mesh network support for disconnected environments
Architecture
Event Ingestion Service: Express.js server for inventory webhooks
Apache Kafka: Distributed event streaming platform
Neo4j Graph Database: Spatial routing engine for mapping nodes and transit routes
Circuit Breaker Pattern: Fault tolerance for intermittent network connections
Technology Stack
Node.js 20+, TypeScript, Express.js, Apache Kafka, Neo4j, Redis, Prometheus, Grafana, Docker

Current Status
The system is currently running with:

Backend server on port 3000
Frontend PWA on port 5174
Kafka and Zookeeper via Docker
Ready for webhook ingestion and routing operations
