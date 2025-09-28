# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies para el cliente Expo.

   ```bash
   npm install
   ```

2. Instala dependencias del backend.

   ```bash
   cd server
   npm install
   cd ..
   ```

3. Ejecuta el backend en otra terminal.

   ```bash
   npm run server
   ```

   El servidor queda escuchando por defecto en `http://localhost:3333`.

4. Arranca la app Expo.

   ```bash
   npx expo start
   ```

En la salida verás opciones para abrir la app en un emulador, simulador o Expo Go. El código fuente principal vive en la carpeta **app** y usa [file-based routing](https://docs.expo.dev/router/introduction).

### Configurar la URL del backend

- En modo desarrollo se aplica automáticamente `http://10.0.2.2:3333` en Android (emulador) y `http://localhost:3333` en iOS/web.
- Si usas un dispositivo físico o un servidor remoto, exporta `EXPO_PUBLIC_API_URL` antes de iniciar Expo, por ejemplo:

  ```bash
  $env:EXPO_PUBLIC_API_URL = "http://192.168.0.10:3333"
  npx expo start
  ```

  (En macOS/Linux utiliza `export EXPO_PUBLIC_API_URL=...`).

- También puedes definir `expo.extra.apiUrl` en `app.json` para establecer un valor fijo.

## Juego de preguntas anónimas

Esta app propone un juego social para grupos que quieran conocerse mejor o simplemente reír un rato:

- **Crear sesión**: una persona actúa como administradora, crea una sala y comparte el código que aparece en pantalla.
- **Unirse con código**: el resto ingresa el código y escoge su nombre para sumarse.
- **Rondas**: cuando el grupo esté listo, el admin inicia una ronda para que cada participante escriba una pregunta anónima dirigida a alguien específico.
- **Presentación**: el admin lanza la ronda para mostrar las preguntas. A quien va dirigida puede responder o tomar la penitencia que acuerde el grupo.
- **Resumen**: al terminar las preguntas, la app muestra qué decidió cada quien y el admin puede volver al lobby para preparar la siguiente ronda.

Todo se conserva en memoria mientras la app siga abierta en el dispositivo. Idealmente, la persona administradora proyecta o comparte pantalla para que el grupo siga la dinámica.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
