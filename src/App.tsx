/**
 * Project Ceres Edge Node Logger - Root Application Component
 * 
 * This is the main application component that provides a dashboard layout
 * with the supply form on the left and a list of cached records on the right.
 */

import React, { useEffect, useState } from 'react';
import { SupplyForm } from './components/SupplyForm';
import { useSyncEngine } from './hooks/useSyncEngine';
import { getAllSupplies, getDatabaseStats, type SupplyRecord } from './utils/db';
import { registerServiceWorker } from './registerSW';

/**
 * App component
 */
const App: React.FC = () => {
  const [supplies, setSupplies] = useState<SupplyRecord[]>([]);
  const [stats, setStats] = useState({
    totalSupplies: 0,
    pendingSupplies: 0,
    syncedSupplies: 0,
    pendingMutations: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [swRegistered, setSwRegistered] = useState(false);

  const syncEngine = useSyncEngine();

  /**
   * Register service worker on mount
   */
  useEffect(() => {
    const registerSW = async () => {
      try {
        await registerServiceWorker();
        setSwRegistered(true);
        console.log('[App] Service worker registered');
      } catch (error) {
        console.error('[App] Failed to register service worker:', error);
      }
    };

    registerSW();
  }, []);

  /**
   * Load supplies from IndexedDB
   */
  const loadSupplies = async () => {
    try {
      setIsLoading(true);
      const allSupplies = await getAllSupplies();
      setSupplies(allSupplies);
    } catch (error) {
      console.error('[App] Failed to load supplies:', error);
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Load database statistics
   */
  const loadStats = async () => {
    try {
      const databaseStats = await getDatabaseStats();
      setStats(databaseStats);
    } catch (error) {
      console.error('[App] Failed to load stats:', error);
    }
  };

  /**
   * Initial data load
   */
  useEffect(() => {
    loadSupplies();
    loadStats();
  }, []);

  /**
   * Refresh data when sync completes
   */
  useEffect(() => {
    if (!syncEngine.isSyncing && syncEngine.lastSyncTime) {
      loadSupplies();
      loadStats();
    }
  }, [syncEngine.isSyncing, syncEngine.lastSyncTime]);

  /**
   * Format date for display
   */
  const formatDate = (timestamp: number): string => {
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  /**
   * Format expiry date
   */
  const formatExpiryDate = (dateString: string): string => {
    const date = new Date(dateString);
    const today = new Date();
    const diffTime = date.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays < 0) {
      return 'Expired';
    } else if (diffDays === 0) {
      return 'Today';
    } else if (diffDays === 1) {
      return 'Tomorrow';
    } else if (diffDays <= 7) {
      return `In ${diffDays} days`;
    } else {
      return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  };

  /**
   * Get sync status badge
   */
  const getSyncStatusBadge = (syncStatus: 'synced' | 'pending') => {
    if (syncStatus === 'synced') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
          <svg className="w-3 h-3 mr-1" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
              clipRule="evenodd"
            />
          </svg>
          Secured to Cloud
        </span>
      );
    } else {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
          <svg className="w-3 h-3 mr-1 animate-pulse" fill="currentColor" viewBox="0 0 20 20">
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
              clipRule="evenodd"
            />
          </svg>
          Pending Cloud Sync
        </span>
      );
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-ceres-800 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <svg
                className="h-8 w-8 text-ceres-400 mr-3"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                />
              </svg>
              <h1 className="text-2xl font-bold">Project Ceres</h1>
            </div>
            <div className="flex items-center space-x-4">
              {/* Network Status */}
              <div className="flex items-center">
                <div
                  className={`h-3 w-3 rounded-full mr-2 ${
                    syncEngine.isOnline ? 'bg-green-400' : 'bg-red-400'
                  }`}
                />
                <span className="text-sm font-medium">
                  {syncEngine.isOnline ? 'Online' : 'Offline'}
                </span>
              </div>
              {/* Service Worker Status */}
              {swRegistered && (
                <div className="flex items-center">
                  <svg
                    className="h-5 w-5 text-ceres-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left Column - Supply Form */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-md p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-6">Log New Supply</h2>
              <SupplyForm />
            </div>

            {/* Sync Status Card */}
            <div className="mt-6 bg-white rounded-xl shadow-md p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Sync Status</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Total Supplies</p>
                  <p className="text-2xl font-bold text-gray-900">{stats.totalSupplies}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Pending Sync</p>
                  <p className="text-2xl font-bold text-amber-600">{stats.pendingSupplies}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Synced</p>
                  <p className="text-2xl font-bold text-green-600">{stats.syncedSupplies}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-600">Queue Size</p>
                  <p className="text-2xl font-bold text-blue-600">{stats.pendingMutations}</p>
                </div>
              </div>

              {/* Manual Sync Button */}
              {syncEngine.isOnline && stats.pendingMutations > 0 && (
                <button
                  onClick={syncEngine.triggerSync}
                  disabled={syncEngine.isSyncing}
                  className="mt-4 w-full px-4 py-2 bg-ceres-600 hover:bg-ceres-700 text-white font-medium rounded-lg disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
                >
                  {syncEngine.isSyncing ? 'Syncing...' : 'Sync Now'}
                </button>
              )}

              {/* Sync Errors */}
              {syncEngine.syncErrors.length > 0 && (
                <div className="mt-4">
                  <button
                    onClick={syncEngine.clearSyncErrors}
                    className="text-sm text-red-600 hover:text-red-800 underline"
                  >
                    Clear {syncEngine.syncErrors.length} sync error(s)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column - Supply List */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-md p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-gray-900">Cached Records</h2>
                <button
                  onClick={loadSupplies}
                  disabled={isLoading}
                  className="text-sm text-ceres-600 hover:text-ceres-800 font-medium disabled:text-gray-400 disabled:cursor-not-allowed"
                >
                  {isLoading ? 'Loading...' : 'Refresh'}
                </button>
              </div>

              {/* Supply List */}
              <div className="space-y-4 max-h-[600px] overflow-y-auto">
                {isLoading ? (
                  <div className="text-center py-8">
                    <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-ceres-600"></div>
                    <p className="mt-2 text-gray-600">Loading supplies...</p>
                  </div>
                ) : supplies.length === 0 ? (
                  <div className="text-center py-8 text-gray-500">
                    <svg
                      className="mx-auto h-12 w-12 text-gray-400"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4"
                      />
                    </svg>
                    <p className="mt-2">No supplies logged yet</p>
                  </div>
                ) : (
                  supplies.map((supply) => (
                    <div
                      key={supply.id}
                      className="border border-gray-200 rounded-lg p-4 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h3 className="font-semibold text-gray-900">{supply.itemType}</h3>
                          <p className="text-sm text-gray-600">{supply.quantityKg} kg</p>
                        </div>
                        {getSyncStatusBadge(supply.syncStatus)}
                      </div>
                      <div className="space-y-1 text-sm text-gray-600">
                        <div className="flex items-center">
                          <svg
                            className="h-4 w-4 mr-2 text-gray-400"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                            />
                          </svg>
                          <span>Expires: {formatExpiryDate(supply.expiryDate)}</span>
                        </div>
                        <div className="flex items-center">
                          <svg
                            className="h-4 w-4 mr-2 text-gray-400"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                            />
                          </svg>
                          <span>Logged: {formatDate(supply.createdAt)}</span>
                        </div>
                        {supply.notes && (
                          <div className="flex items-start mt-2">
                            <svg
                              className="h-4 w-4 mr-2 text-gray-400 mt-0.5"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"
                              />
                            </svg>
                            <span className="text-gray-700">{supply.notes}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 mt-8">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <p className="text-center text-sm text-gray-500">
            Project Ceres Edge Node Logger v1.0.0
          </p>
        </div>
      </footer>
    </div>
  );
};

export default App;
