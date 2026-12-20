import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { fleetApi, FleetVehicle, Point } from '../services/fleet';

// The socket lives on the API's origin; in development Vite proxies it
const apiUrl: string = import.meta.env.VITE_API_BASE_URL ?? '';
const socketUrl = apiUrl.startsWith('http') ? new URL(apiUrl).origin : window.location.origin;

export function useLiveFleet() {
  const client = useQueryClient();
  // Polling is the fallback if the socket cannot connect
  const query = useQuery({ queryKey: ['fleet'], queryFn: fleetApi.fleet, refetchInterval: 15_000 });

  useEffect(() => {
    const socket = io(socketUrl, {
      auth: { token: localStorage.getItem('navora_access_token') },
    });
    socket.on('vehicle:location', ({ vehicleId, position }: { vehicleId: string; position: Point }) => {
      client.setQueryData<FleetVehicle[]>(['fleet'], (fleet) =>
        fleet?.map((v) => (v.id === vehicleId ? { ...v, position } : v))
      );
    });
    socket.on('dispatch:changed', () => void client.invalidateQueries());
    return () => {
      socket.disconnect();
    };
  }, [client]);

  return query;
}
