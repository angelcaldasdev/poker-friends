# ♠️ Poker Friends

Texas Hold'em en tiempo real para jugar con amigos, directo desde el navegador y con **fichas virtuales gratis** (sin dinero real).

[![Demo](https://img.shields.io/badge/Jugar-GitHub%20Pages-e8b341?logo=github&logoColor=white)](https://angelcaldasdev.github.io/poker-friends/)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Firebase](https://img.shields.io/badge/Firebase-FFCA28?logo=firebase&logoColor=black)

🎮 **Demo:** https://angelcaldasdev.github.io/poker-friends/

> Juego creado con fines recreativos. Las fichas y monedas no tienen valor real ni se pueden canjear.

## ✨ Funciones

- 🔐 **Inicio de sesión** con Google o con correo y contraseña.
- 👤 **Perfil**: foto de Google o avatar a elegir.
- 🪙 **Bolsa de monedas**: empiezas con 5000 y se recargan +500 cada 2 horas (hasta 5000). Sentarte a una mesa cuesta 1000.
- 🪑 **Mesas privadas** con código de 5 letras y enlace de invitación.
- 🃏 **Texas Hold'em completo**: ciegas 10/20, igualar, subir, retirarse, **all-in** y botes secundarios.
- 🧠 **Tu jugada en vivo**: pareja, trío, escalera, color, full house…
- ⏱️ **Reloj de 25 s por turno**: si se acaba, pasa o se retira.
- ✅ **Jugadas marcadas de antemano**: pasar/retirarse, igualar o all-in.
- 💬 **Chat de la mesa** con mensajes de texto y **notas de voz** de hasta 12 s.
- 🎷 **Sonido ambiente de jazz**, fichas animadas y celebración del ganador.

## 🛠️ Tecnologías

| Parte | Herramienta |
|---|---|
| Interfaz | HTML, CSS y JavaScript (módulos ES, sin frameworks) |
| Login y base de datos en tiempo real | Firebase Authentication y Cloud Firestore (plan gratuito) |
| Hosting | GitHub Pages |
| Sonido y voz | Web Audio API y MediaRecorder |

## ⚙️ Cómo funciona

No hay servidor propio. El **anfitrión de la mesa hace de crupier**: su navegador baraja, reparte y aplica las reglas. Los demás jugadores envían sus acciones a Firestore y todos ven el estado de la mesa en tiempo real.

Las cartas de cada jugador se guardan en un documento privado que solo puede leer su dueño. Las reglas de seguridad de Firestore lo garantizan.

## 📁 Estructura

```
poker-friends/
├── index.html    # Pantallas: inicio de sesión, lobby y mesa
├── style.css     # Diseño de la sala
├── app.js        # Login, lobby, motor del juego y mesa
├── efectos.js    # Sonidos y celebración del ganador
├── chat.js       # Chat de texto y notas de voz
├── logo.svg      # Logo y favicon
└── crupier.svg   # Crupier de la mesa
```

## 🚀 Ejecutar en tu computadora

1. Clona el repositorio:
   ```bash
   git clone https://github.com/angelcaldasdev/poker-friends.git
   ```
2. Ábrelo en VS Code y usa la extensión **Live Server** (clic derecho en `index.html` → *Open with Live Server*).
3. No abras `index.html` con doble clic: los módulos de JavaScript no funcionan desde `file://`.

## 🔥 Configurar tu propio Firebase

1. Crea un proyecto en [Firebase](https://console.firebase.google.com) y registra una **app web**.
2. En **Authentication** activa los proveedores **Google** y **Correo/contraseña**.
3. En **Firestore Database** crea la base en modo producción.
4. Copia tu `firebaseConfig` en `app.js` (la configuración web no es secreta; la protegen las reglas).
5. Publica las reglas de abajo en **Firestore → Reglas**.
6. En **Authentication → Configuración → Dominios autorizados** agrega tu dominio de GitHub Pages.

<details>
<summary>📜 Reglas de seguridad de Firestore</summary>

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Perfil y monedas: cada usuario solo lee y escribe el suyo
    match /usuarios/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }

    match /mesas/{codigo} {
      function esAnfitrion() {
        return request.auth != null &&
          get(/databases/$(database)/documents/mesas/$(codigo)).data.anfitrion == request.auth.uid;
      }

      allow read: if request.auth != null;
      allow create: if request.auth != null && request.resource.data.anfitrion == request.auth.uid;
      allow update, delete: if esAnfitrion();

      // Cartas privadas: solo las ve su dueño y el anfitrión
      match /manos/{uid} {
        allow read: if request.auth != null && (request.auth.uid == uid || esAnfitrion());
        allow write: if esAnfitrion();
      }

      // Acciones: cualquiera envía las suyas, solo el anfitrión las lee y borra
      match /acciones/{id} {
        allow create: if request.auth != null && request.resource.data.uid == request.auth.uid;
        allow read, delete: if esAnfitrion();
      }

      // Chat: todos leen; cada uno escribe con su uid y con límites de tamaño
      match /chat/{id} {
        allow read: if request.auth != null;
        allow create: if request.auth != null
          && request.resource.data.uid == request.auth.uid
          && request.resource.data.keys().hasOnly(['uid', 'nombre', 'texto', 'audio', 'seg', 'ts'])
          && request.resource.data.get('texto', '').size() <= 300
          && request.resource.data.get('audio', '').size() <= 400000;
      }
    }
  }
}
```

</details>

## 🗺️ Próximas mejoras

- Recompra de fichas y torneos.
- Préstamo de monedas entre amigos.
- Ranking de jugadores.

## 👤 Autor

**Angel Rafael Caldas Ocmín** · [@angelcaldasdev](https://github.com/angelcaldasdev)

© 2026 Poker Friends. Todos los derechos reservados. · Hecho por **ArcoDev**