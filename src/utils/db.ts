/**
 * Project Ceres Edge Node Logger - IndexedDB Utility
 * 
 * This module provides a robust IndexedDB interface using the idb library.
 * It manages two object stores:
 * - supplies: Stores supply records with sync status
 * - syncQueue: Stores mutation operations for background sync
 */

import { openDB, DBSchema, IDBPDatabase } from 'idb';

/**
 * Database schema definition
 */
interface CeresLoggerDB extends DBSchema {
  supplies: {
    key: string;
    value: SupplyRecord;
    indexes: {
      'syncStatus': 'synced' | 'pending';
      'createdAt': number;
      'itemType': string;
    };
  };
  syncQueue: {
    key: string;
    value: SyncQueueItem;
    indexes: {
      'timestamp': number;
      'status': 'pending' | 'processing' | 'failed';
    };
  };
}

/**
 * Supply record interface
 */
export interface SupplyRecord {
  id: string;
  itemType: string;
  quantityKg: number;
  expiryDate: string;
  notes: string;
  syncStatus: 'synced' | 'pending';
  createdAt: number;
  updatedAt: number;
  location?: {
    latitude?: number;
    longitude?: number;
    accuracy?: number;
  };
}

/**
 * Sync queue item interface
 */
export interface SyncQueueItem {
  id: string;
  method: 'POST' | 'PUT' | 'DELETE';
  endpoint: string;
  body: unknown;
  timestamp: number;
  status: 'pending' | 'processing' | 'failed';
  retryCount: number;
  lastError?: string;
  supplyId?: string;
}

/**
 * Database configuration
 */
const DB_NAME = 'CeresLoggerDB';
const DB_VERSION = 1;

let db: IDBPDatabase<CeresLoggerDB> | null = null;

/**
 * Initialize the IndexedDB database
 * 
 * @returns Promise that resolves to the database instance
 */
export async function initDB(): Promise<IDBPDatabase<CeresLoggerDB>> {
  if (db) {
    return db;
  }

  try {
    db = await openDB<CeresLoggerDB>(DB_NAME, DB_VERSION, {
      upgrade(database, oldVersion, newVersion) {
        console.log(`[DB] Upgrading database from version ${oldVersion} to ${newVersion}`);

        // Create supplies store
        if (!database.objectStoreNames.contains('supplies')) {
          const suppliesStore = database.createObjectStore('supplies', { keyPath: 'id' });
          suppliesStore.createIndex('syncStatus', 'syncStatus');
          suppliesStore.createIndex('createdAt', 'createdAt');
          suppliesStore.createIndex('itemType', 'itemType');
          console.log('[DB] Created supplies store');
        }

        // Create syncQueue store
        if (!database.objectStoreNames.contains('syncQueue')) {
          const syncQueueStore = database.createObjectStore('syncQueue', { keyPath: 'id' });
          syncQueueStore.createIndex('timestamp', 'timestamp');
          syncQueueStore.createIndex('status', 'status');
          console.log('[DB] Created syncQueue store');
        }

        // Handle future schema migrations
        if (oldVersion < 1 && newVersion >= 1) {
          // Initial schema setup
        }
      },
      blocking(currentVersion, blockedVersion) {
        console.log(`[DB] Database blocked from version ${blockedVersion} to ${currentVersion}`);
      },
      terminated() {
        console.log('[DB] Database connection terminated');
        db = null;
      },
    });

    console.log('[DB] Database initialized successfully');
    return db;
  } catch (error) {
    console.error('[DB] Failed to initialize database:', error);
    throw new Error(`Failed to initialize database: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Get the database instance
 * 
 * @returns Promise that resolves to the database instance
 */
export async function getDB(): Promise<IDBPDatabase<CeresLoggerDB>> {
  if (!db) {
    return await initDB();
  }
  return db;
}

/**
 * Save a supply record offline
 * 
 * @param supply - The supply record to save
 * @returns Promise that resolves to the saved record
 */
export async function saveSupplyOffline(supply: Omit<SupplyRecord, 'id' | 'createdAt' | 'updatedAt' | 'syncStatus'>): Promise<SupplyRecord> {
  try {
    const database = await getDB();
    
    const now = Date.now();
    const newSupply: SupplyRecord = {
      ...supply,
      id: generateUUID(),
      syncStatus: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    await database.add('supplies', newSupply);
    console.log('[DB] Supply saved offline:', newSupply.id);

    // Add to sync queue
    await enqueueMutation({
      method: 'POST',
      endpoint: '/api/v1/ingest/inventory',
      body: transformSupplyToWebhook(newSupply),
      timestamp: now,
      status: 'pending',
      retryCount: 0,
      supplyId: newSupply.id,
    });

    return newSupply;
  } catch (error) {
    console.error('[DB] Failed to save supply offline:', error);
    throw new Error(`Failed to save supply offline: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Get all pending supplies
 * 
 * @returns Promise that resolves to an array of pending supply records
 */
export async function getPendingSupplies(): Promise<SupplyRecord[]> {
  try {
    const database = await getDB();
    
    const pendingSupplies = await database.getAllFromIndex(
      'supplies',
      'syncStatus',
      'pending'
    );

    console.log(`[DB] Found ${pendingSupplies.length} pending supplies`);
    return pendingSupplies;
  } catch (error) {
    console.error('[DB] Failed to get pending supplies:', error);
    throw new Error(`Failed to get pending supplies: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Get all supplies
 * 
 * @returns Promise that resolves to an array of all supply records
 */
export async function getAllSupplies(): Promise<SupplyRecord[]> {
  try {
    const database = await getDB();
    
    const allSupplies = await database.getAll('supplies');
    
    // Sort by createdAt descending (newest first)
    allSupplies.sort((a, b) => b.createdAt - a.createdAt);

    console.log(`[DB] Found ${allSupplies.length} total supplies`);
    return allSupplies;
  } catch (error) {
    console.error('[DB] Failed to get all supplies:', error);
    throw new Error(`Failed to get all supplies: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Get a supply record by ID
 * 
 * @param id - The supply record ID
 * @returns Promise that resolves to the supply record or undefined
 */
export async function getSupplyById(id: string): Promise<SupplyRecord | undefined> {
  try {
    const database = await getDB();
    
    const supply = await database.get('supplies', id);
    
    return supply;
  } catch (error) {
    console.error('[DB] Failed to get supply by ID:', error);
    throw new Error(`Failed to get supply by ID: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Update a supply record
 * 
 * @param id - The supply record ID
 * @param updates - The updates to apply
 * @returns Promise that resolves to the updated record
 */
export async function updateSupply(id: string, updates: Partial<SupplyRecord>): Promise<SupplyRecord> {
  try {
    const database = await getDB();
    
    const existing = await database.get('supplies', id);
    
    if (!existing) {
      throw new Error(`Supply record not found: ${id}`);
    }

    const updated: SupplyRecord = {
      ...existing,
      ...updates,
      updatedAt: Date.now(),
    };

    await database.put('supplies', updated);
    console.log('[DB] Supply updated:', id);

    return updated;
  } catch (error) {
    console.error('[DB] Failed to update supply:', error);
    throw new Error(`Failed to update supply: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Delete a supply record
 * 
 * @param id - The supply record ID
 * @returns Promise that resolves when deletion is complete
 */
export async function deleteSupply(id: string): Promise<void> {
  try {
    const database = await getDB();
    
    await database.delete('supplies', id);
    console.log('[DB] Supply deleted:', id);
  } catch (error) {
    console.error('[DB] Failed to delete supply:', error);
    throw new Error(`Failed to delete supply: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Enqueue a mutation operation for sync
 * 
 * @param mutation - The mutation to enqueue
 * @returns Promise that resolves when the mutation is enqueued
 */
export async function enqueueMutation(mutation: Omit<SyncQueueItem, 'id'>): Promise<SyncQueueItem> {
  try {
    const database = await getDB();
    
    const newMutation: SyncQueueItem = {
      ...mutation,
      id: generateUUID(),
    };

    await database.add('syncQueue', newMutation);
    console.log('[DB] Mutation enqueued:', newMutation.id);

    return newMutation;
  } catch (error) {
    console.error('[DB] Failed to enqueue mutation:', error);
    throw new Error(`Failed to enqueue mutation: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Get all pending mutations from the sync queue
 * 
 * @returns Promise that resolves to an array of pending mutations
 */
export async function getPendingMutations(): Promise<SyncQueueItem[]> {
  try {
    const database = await getDB();
    
    const pendingMutations = await database.getAllFromIndex(
      'syncQueue',
      'status',
      'pending'
    );

    // Sort by timestamp ascending (oldest first)
    pendingMutations.sort((a, b) => a.timestamp - b.timestamp);

    console.log(`[DB] Found ${pendingMutations.length} pending mutations`);
    return pendingMutations;
  } catch (error) {
    console.error('[DB] Failed to get pending mutations:', error);
    throw new Error(`Failed to get pending mutations: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Dequeue a mutation from the sync queue
 * 
 * @param id - The mutation ID
 * @returns Promise that resolves when the mutation is dequeued
 */
export async function dequeueMutation(id: string): Promise<void> {
  try {
    const database = await getDB();
    
    await database.delete('syncQueue', id);
    console.log('[DB] Mutation dequeued:', id);
  } catch (error) {
    console.error('[DB] Failed to dequeue mutation:', error);
    throw new Error(`Failed to dequeue mutation: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Update a mutation's status
 * 
 * @param id - The mutation ID
 * @param status - The new status
 * @param lastError - Optional error message
 * @returns Promise that resolves when the mutation is updated
 */
export async function updateMutationStatus(
  id: string,
  status: SyncQueueItem['status'],
  lastError?: string
): Promise<void> {
  try {
    const database = await getDB();
    
    const existing = await database.get('syncQueue', id);
    
    if (!existing) {
      throw new Error(`Mutation not found: ${id}`);
    }

    const updated: SyncQueueItem = {
      ...existing,
      status,
      lastError,
      retryCount: status === 'failed' ? existing.retryCount + 1 : existing.retryCount,
    };

    await database.put('syncQueue', updated);
    console.log('[DB] Mutation status updated:', id, status);
  } catch (error) {
    console.error('[DB] Failed to update mutation status:', error);
    throw new Error(`Failed to update mutation status: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Clear all data from the database
 * 
 * @returns Promise that resolves when the database is cleared
 */
export async function clearDatabase(): Promise<void> {
  try {
    const database = await getDB();
    
    await database.clear('supplies');
    await database.clear('syncQueue');
    
    console.log('[DB] Database cleared');
  } catch (error) {
    console.error('[DB] Failed to clear database:', error);
    throw new Error(`Failed to clear database: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Get database statistics
 * 
 * @returns Promise that resolves to database statistics
 */
export async function getDatabaseStats(): Promise<{
  totalSupplies: number;
  pendingSupplies: number;
  syncedSupplies: number;
  pendingMutations: number;
}> {
  try {
    const database = await getDB();
    
    const allSupplies = await database.getAll('supplies');
    const pendingMutations = await database.getAllFromIndex('syncQueue', 'status', 'pending');
    
    const pendingSupplies = allSupplies.filter((s) => s.syncStatus === 'pending').length;
    const syncedSupplies = allSupplies.filter((s) => s.syncStatus === 'synced').length;

    return {
      totalSupplies: allSupplies.length,
      pendingSupplies,
      syncedSupplies,
      pendingMutations: pendingMutations.length,
    };
  } catch (error) {
    console.error('[DB] Failed to get database stats:', error);
    throw new Error(`Failed to get database stats: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Generate a UUID v4
 * 
 * @returns UUID string
 */
function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Transform a supply record to webhook payload format
 * 
 * @param supply - The supply record
 * @returns Webhook payload
 */
function transformSupplyToWebhook(supply: SupplyRecord): {
  corporateId: string;
  locationId: string;
  items: Array<{
    itemType: string;
    quantityKg: number;
    expiryTimestamp: number;
    temperatureCelsius?: number;
    requiresRefrigeration?: boolean;
  }>;
  latitude: number;
  longitude: number;
  timestamp: number;
} {
  return {
    corporateId: 'ceres-edge-logger',
    locationId: supply.id,
    items: [
      {
        itemType: supply.itemType,
        quantityKg: supply.quantityKg,
        expiryTimestamp: new Date(supply.expiryDate).getTime(),
      },
    ],
    latitude: supply.location?.latitude || 0,
    longitude: supply.location?.longitude || 0,
    timestamp: supply.createdAt,
  };
}

export default {
  initDB,
  getDB,
  saveSupplyOffline,
  getPendingSupplies,
  getAllSupplies,
  getSupplyById,
  updateSupply,
  deleteSupply,
  enqueueMutation,
  getPendingMutations,
  dequeueMutation,
  updateMutationStatus,
  clearDatabase,
  getDatabaseStats,
};
