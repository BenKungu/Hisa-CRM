import apiClient from './api';

export const omService = {
  // List Old Mutual policies (search, company, status, linked)
  getOmPolicies: async (params?: any): Promise<any> => {
    try {
      const response = await apiClient.get('/om', { params });
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to get Old Mutual policies' };
    }
  },

  getOmStats: async (): Promise<any> => {
    try {
      const response = await apiClient.get('/om/stats');
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to get Old Mutual stats' };
    }
  },

  // One policy with linked client and change history
  getOmPolicy: async (id: string): Promise<any> => {
    try {
      const response = await apiClient.get(`/om/${id}`);
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to get Old Mutual policy' };
    }
  },

  // Upload an OMLAC / OMLAK Premium Arrears Report
  importOm: async (formData: FormData): Promise<any> => {
    try {
      const response = await apiClient.post('/om/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to import Old Mutual report' };
    }
  },

  // Excel of the rows currently shown on the page
  exportOm: async (contractIds: string[]): Promise<Blob> => {
    try {
      const response = await apiClient.post('/om/export', { contractIds }, { responseType: 'blob' });
      return response.data;
    } catch (error: any) {
      throw error.response?.data || { error: 'Failed to export Old Mutual policies' };
    }
  },
};
