const config = {
  appId: 'org.saudas.welfare',
  appName: 'SAUDAS সাউদাস',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1800,
      backgroundColor: '#059669',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#047857',
    },
  },
};

export default config;
