import { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

export default function useAndroidBackButton() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;

    let handle;

    App.addListener('backButton', () => {
      const rootRoutes = ['/', '/login', '/dashboard'];

      if (rootRoutes.includes(location.pathname)) {
        App.exitApp();
      } else {
        navigate(-1);
      }
    }).then((h) => {
      handle = h;
    });

    return () => {
      if (handle) handle.remove();
    };
  }, [location.pathname, navigate]);
}