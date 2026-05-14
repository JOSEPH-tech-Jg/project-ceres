/**
 * Project Ceres Edge Node Logger - Supply Form Component
 * 
 * This component provides a mobile-optimized form for logging food supplies
 * in field environments with large tap targets, high contrast, and offline support.
 */

import React, { useState, useEffect } from 'react';
import { saveSupplyOffline, type SupplyRecord } from '../utils/db';

/**
 * Form data interface
 */
interface FormData {
  itemType: string;
  quantityKg: number;
  expiryDate: string;
  notes: string;
}

/**
 * Form validation errors interface
 */
interface FormErrors {
  itemType?: string;
  quantityKg?: string;
  expiryDate?: string;
  notes?: string;
}

/**
 * Item type options
 */
const ITEM_TYPES = [
  'Vegetables',
  'Fruits',
  'Grains',
  'Dairy',
  'Meat',
  'Seafood',
  'Baked Goods',
  'Beverages',
  'Canned Goods',
  'Dry Goods',
  'Prepared Foods',
  'Other',
];

/**
 * SupplyForm component
 */
export const SupplyForm: React.FC = () => {
  const [formData, setFormData] = useState<FormData>({
    itemType: '',
    quantityKg: 0,
    expiryDate: '',
    notes: '',
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [location, setLocation] = useState<{ latitude: number; longitude: number; accuracy: number } | null>(null);

  /**
   * Monitor online/offline status
   */
  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      console.log('[SupplyForm] Network status: online');
    };

    const handleOffline = () => {
      setIsOffline(true);
      console.log('[SupplyForm] Network status: offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  /**
   * Get current location
   */
  useEffect(() => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setLocation({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
          });
        },
        (error) => {
          console.warn('[SupplyForm] Geolocation error:', error);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 0,
        }
      );
    }
  }, []);

  /**
   * Validate form data
   */
  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (!formData.itemType.trim()) {
      newErrors.itemType = 'Item type is required';
    }

    if (formData.quantityKg <= 0) {
      newErrors.quantityKg = 'Quantity must be greater than 0';
    }

    if (formData.quantityKg > 10000) {
      newErrors.quantityKg = 'Quantity cannot exceed 10,000 kg';
    }

    if (!formData.expiryDate) {
      newErrors.expiryDate = 'Expiry date is required';
    } else {
      const expiryDate = new Date(formData.expiryDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (expiryDate < today) {
        newErrors.expiryDate = 'Expiry date cannot be in the past';
      }
    }

    if (formData.notes.length > 500) {
      newErrors.notes = 'Notes must be less than 500 characters';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  /**
   * Handle form submission
   */
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);
    setSubmitSuccess(false);

    try {
      const supplyData: Omit<SupplyRecord, 'id' | 'createdAt' | 'updatedAt' | 'syncStatus'> = {
        itemType: formData.itemType,
        quantityKg: formData.quantityKg,
        expiryDate: formData.expiryDate,
        notes: formData.notes.trim(),
        location: location || undefined,
      };

      // Save to IndexedDB (works offline or online)
      await saveSupplyOffline(supplyData);

      setSubmitSuccess(true);

      // Reset form after successful submission
      setFormData({
        itemType: '',
        quantityKg: 0,
        expiryDate: '',
        notes: '',
      });

      // Hide success message after 3 seconds
      setTimeout(() => {
        setSubmitSuccess(false);
      }, 3000);
    } catch (error) {
      console.error('[SupplyForm] Failed to save supply:', error);
      alert('Failed to save supply. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  /**
   * Handle input change
   */
  const handleInputChange = (field: keyof FormData, value: string | number): void => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));

    // Clear error for this field when user starts typing
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  return (
    <div className="w-full max-w-md mx-auto p-4">
      {/* Offline Status Banner */}
      {isOffline && (
        <div className="mb-4 p-3 bg-amber-100 border-l-4 border-amber-500 rounded-r-md">
          <div className="flex items-center">
            <svg
              className="w-5 h-5 text-amber-500 mr-2"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <span className="text-amber-800 font-medium text-sm">
              You are offline. Data will be saved locally and synced when connection is restored.
            </span>
          </div>
        </div>
      )}

      {/* Success Banner */}
      {submitSuccess && (
        <div className="mb-4 p-3 bg-green-100 border-l-4 border-green-500 rounded-r-md animate-fade-in">
          <div className="flex items-center">
            <svg
              className="w-5 h-5 text-green-500 mr-2"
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
            <span className="text-green-800 font-medium text-sm">
              {isOffline ? 'Saved Offline Successfully' : 'Supply Logged Successfully'}
            </span>
          </div>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Item Type Dropdown */}
        <div>
          <label
            htmlFor="itemType"
            className="block text-sm font-semibold text-gray-800 mb-2"
          >
            Item Type <span className="text-red-500">*</span>
          </label>
          <select
            id="itemType"
            value={formData.itemType}
            onChange={(e) => handleInputChange('itemType', e.target.value)}
            disabled={isSubmitting}
            className={`w-full px-4 py-3 text-lg border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-ceres-500 focus:border-transparent transition-colors ${
              errors.itemType
                ? 'border-red-500 bg-red-50'
                : 'border-gray-300 bg-white'
            } disabled:bg-gray-100 disabled:cursor-not-allowed`}
          >
            <option value="">Select item type</option>
            {ITEM_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          {errors.itemType && (
            <p className="mt-1 text-sm text-red-600">{errors.itemType}</p>
          )}
        </div>

        {/* Quantity Input */}
        <div>
          <label
            htmlFor="quantityKg"
            className="block text-sm font-semibold text-gray-800 mb-2"
          >
            Quantity (kg) <span className="text-red-500">*</span>
          </label>
          <input
            type="number"
            id="quantityKg"
            value={formData.quantityKg || ''}
            onChange={(e) => handleInputChange('quantityKg', parseFloat(e.target.value) || 0)}
            step="0.1"
            min="0"
            max="10000"
            disabled={isSubmitting}
            placeholder="Enter quantity in kilograms"
            className={`w-full px-4 py-3 text-lg border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-ceres-500 focus:border-transparent transition-colors ${
              errors.quantityKg
                ? 'border-red-500 bg-red-50'
                : 'border-gray-300 bg-white'
            } disabled:bg-gray-100 disabled:cursor-not-allowed`}
          />
          {errors.quantityKg && (
            <p className="mt-1 text-sm text-red-600">{errors.quantityKg}</p>
          )}
        </div>

        {/* Expiry Date Input */}
        <div>
          <label
            htmlFor="expiryDate"
            className="block text-sm font-semibold text-gray-800 mb-2"
          >
            Estimated Expiry Date <span className="text-red-500">*</span>
          </label>
          <input
            type="date"
            id="expiryDate"
            value={formData.expiryDate}
            onChange={(e) => handleInputChange('expiryDate', e.target.value)}
            disabled={isSubmitting}
            min={new Date().toISOString().split('T')[0]}
            className={`w-full px-4 py-3 text-lg border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-ceres-500 focus:border-transparent transition-colors ${
              errors.expiryDate
                ? 'border-red-500 bg-red-50'
                : 'border-gray-300 bg-white'
            } disabled:bg-gray-100 disabled:cursor-not-allowed`}
          />
          {errors.expiryDate && (
            <p className="mt-1 text-sm text-red-600">{errors.expiryDate}</p>
          )}
        </div>

        {/* Notes Textarea */}
        <div>
          <label
            htmlFor="notes"
            className="block text-sm font-semibold text-gray-800 mb-2"
          >
            Notes <span className="text-gray-500">(optional)</span>
          </label>
          <textarea
            id="notes"
            value={formData.notes}
            onChange={(e) => handleInputChange('notes', e.target.value)}
            disabled={isSubmitting}
            rows={4}
            maxLength={500}
            placeholder="Add any additional notes about this supply..."
            className={`w-full px-4 py-3 text-base border-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-ceres-500 focus:border-transparent transition-colors resize-none ${
              errors.notes
                ? 'border-red-500 bg-red-50'
                : 'border-gray-300 bg-white'
            } disabled:bg-gray-100 disabled:cursor-not-allowed`}
          />
          <div className="flex justify-between mt-1">
            {errors.notes && (
              <p className="text-sm text-red-600">{errors.notes}</p>
            )}
            <p className={`text-sm ${errors.notes ? 'text-red-600' : 'text-gray-500'} ml-auto`}>
              {formData.notes.length}/500
            </p>
          </div>
        </div>

        {/* Location Display */}
        {location && (
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <div className="flex items-center">
              <svg
                className="w-5 h-5 text-blue-500 mr-2"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                />
              </svg>
              <div className="text-sm text-blue-800">
                <span className="font-medium">Location captured:</span>{' '}
                {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}
                <span className="text-blue-600 ml-2">
                  (±{Math.round(location.accuracy)}m)
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full px-6 py-4 text-lg font-semibold text-white bg-ceres-600 hover:bg-ceres-700 focus:outline-none focus:ring-4 focus:ring-ceres-300 disabled:bg-gray-400 disabled:cursor-not-allowed transition-all duration-200 rounded-lg shadow-md hover:shadow-lg"
        >
          {isSubmitting ? (
            <span className="flex items-center justify-center">
              <svg
                className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
              Saving...
            </span>
          ) : (
            isOffline ? 'Save Offline' : 'Log Supply'
          )}
        </button>
      </form>
    </div>
  );
};

export default SupplyForm;
