# Pruebas automáticas

GitHub las ejecuta solas con cada cambio (pestaña **Actions**). Comprueban que la app:

1. abre sin errores y todas las pestañas tienen contenido;
2. funciona sin conexión, fotos incluidas;
3. no pierde lo guardado al cerrarla, al actualizarse, al restaurar una copia ni al sincronizar dos dispositivos.

Usan solo datos inventados y un GitHub de mentira. No tocan los datos reales.

Para ejecutarlas en un ordenador con Node:

    cd pruebas
    npm ci
    npx playwright install chromium webkit
    npm test
