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

### 🃏 El juego
- **Texas Hold'em** con igualar, subir, retirarse, **all-in** y botes secundarios.
- **Mesas privadas** de hasta 9 jugadores, con código de 5 letras y enlace de invitación.
- **Entrada a elección** (mínimo 50 fichas); las ciegas se ajustan a la entrada.
- **Recarga en la mesa** sin tener que salir.
- **Reloj de 25 s por turno**: si hay apuesta por pagar, te retiras; si no, pasas una vez por mano.
- **Tu jugada en vivo** y jugadas marcadas de antemano.
- **Aby**, la crupier, que también recibe propinas.

### 👤 Tu cuenta
- Acceso con **Google**, **correo y contraseña** o como **invitado** (500 monedas, 4 horas).
- **Nombre único** y avatar a elegir.
- **Bolsa de monedas**: las cuentas registradas empiezan con 5000 y recargan +500 cada 2 horas (hasta 5000).
- **Historial** de movimientos.
- **Perfiles** con manos, récords, tipo de jugador y fecha de ingreso, con aviso de visita.
- **Tienda**: mascotas, marcos de avatar y dorsos de cartas.

### 🎉 Para compartir con amigos
- **Chat** de texto, **notas de voz** de hasta 12 s y **voz en vivo**.
- **Spotify** y **YouTube** compartidos con la mesa.
- **Bebidas y regalos** para otros jugadores.
- Jazz de ambiente, fichas animadas y celebración del ganador.

## 🛠️ Tecnologías

| Parte | Herramienta |
|---|---|
| Interfaz | HTML, CSS y JavaScript (módulos ES, sin frameworks) |
| Login y base de datos en tiempo real | Firebase Authentication y Cloud Firestore (plan gratuito) |
| Hosting | GitHub Pages |
| Sonido y voz | Web Audio API, MediaRecorder y WebRTC |
| Música | Reproductores de Spotify y YouTube |
| Pruebas | Node.js (`node --test`) y GitHub Actions |

## ⚙️ Cómo funciona

No hay servidor propio. El **anfitrión de la mesa hace de crupier**: su navegador baraja, reparte y aplica las reglas. Los demás jugadores envían sus acciones a Firestore y todos ven el estado de la mesa en tiempo real.

Las cartas de cada jugador se guardan en un documento privado que solo pueden leer su dueño y el anfitrión, que es quien reparte. Las reglas de seguridad de Firestore lo garantizan.

## 📁 Estructura

```
poker-friends/
├── index.html             # Pantallas: inicio de sesión, lobby y mesa
├── css/                   # style, mesa, cartas y diseno
├── img/                   # Logo, crupier y Misha
├── js/
│   ├── app.js             # Lobby, motor del juego y mesa
│   ├── juego/
│   │   ├── efectos.js     # Sonidos y celebración
│   │   └── mejoras.js     # Suspenso, reparto automático y victoria
│   ├── jugador/
│   │   ├── sesion.js      # Inicio de sesión y registro
│   │   ├── cuenta.js      # Nombre único, historial y mesa activa
│   │   ├── perfil.js      # Perfil de los jugadores
│   │   └── extras.js      # Invitado y Misha
│   ├── social/
│   │   ├── chat.js        # Chat y notas de voz
│   │   ├── voz.js         # Voz en vivo
│   │   ├── youtube.js     # Reproductor de YouTube
│   │   └── novedades.js   # Marcos, dorsos y Spotify
│   └── tienda/
│       ├── tienda.js      # Accesorios y regalos
│       ├── temas.js       # Colecciones temáticas
│       └── mascotas.js    # Mascotas y crupier
├── pruebas/               # Pruebas automáticas
└── .github/workflows/     # Pruebas en cada push
```

## 🆕 Cambios recientes

- Reproductor de **YouTube** para compartir videos con la mesa.
- **Perfiles** con récords, tipo de jugador, fecha de ingreso y aviso de visita.
- **Pruebas automáticas** y ejecución con GitHub Actions.
- Correcciones en las mascotas, la recarga, el tiempo por turno y el reparto del bote.
- Proyecto organizado en las carpetas `css/`, `img/` y `js/`.

## 🚀 Ejecutar en tu computadora

1. Clona el repositorio:
   ```bash
   git clone https://github.com/angelcaldasdev/poker-friends.git
   ```
2. Ábrelo en VS Code y usa la extensión **Live Server** (clic derecho en `index.html` → *Open with Live Server*).
3. No abras `index.html` con doble clic: los módulos de JavaScript no funcionan desde `file://`.

## 🧪 Pruebas

Con Node.js 18 o superior:

```bash
node --test
```

Comprueban las jugadas, el tiempo por turno, las recargas, el reparto del bote y 1000 manos al azar. GitHub Actions las ejecuta en cada push. No cubren la interfaz ni la conexión con Firebase.

## 🔥 Configurar tu propio Firebase

1. Crea un proyecto en [Firebase](https://console.firebase.google.com) y registra una **app web**.
2. En **Authentication** activa los proveedores **Google**, **Correo/contraseña** y **Anónimo** (para invitados).
3. En **Firestore Database** crea la base en modo producción.
4. Copia tu `firebaseConfig` en `js/app.js` (la configuración web no es secreta; la protegen las reglas).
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

      // Historial: solo tú lo lees y solo puedes agregar (no se edita ni se borra)
      match /movimientos/{id} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow create: if request.auth != null && request.auth.uid == uid
          && request.resource.data.keys().hasOnly(['tipo', 'monto', 'saldo', 'mesa', 'mano', 'ts', 'detalle']);
      }
    }

    // Nombres únicos: el nombre (minúsculas, sin tildes) es el ID; solo se crea si no existe
    match /nombres/{clave} {
      allow read: if request.auth != null;
      allow create: if request.auth != null
        && request.resource.data.keys().hasOnly(['uid'])
        && request.resource.data.uid == request.auth.uid;
      allow delete: if request.auth != null && resource.data.uid == request.auth.uid;
    }

    match /mesas/{codigo} {
      // ¿El usuario es el anfitrión (crupier) de esta mesa?
      function esAnfitrion() {
        return request.auth != null &&
          get(/databases/$(database)/documents/mesas/$(codigo)).data.anfitrion == request.auth.uid;
      }

      allow read: if request.auth != null;
      allow create: if request.auth != null && request.resource.data.anfitrion == request.auth.uid;
      allow update, delete: if esAnfitrion();

      // Cartas privadas: solo las ve su dueño (y el anfitrión que reparte)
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

      // Voz: quién está conectado (cada uno escribe solo su propia presencia)
      match /voz/{uid} {
        allow read: if request.auth != null;
        allow write: if request.auth != null && request.auth.uid == uid;
      }

      // Voz: mensajes de conexión entre dos jugadores (solo los lee y borra el destinatario)
      match /senales/{id} {
        allow create: if request.auth != null
          && request.resource.data.de == request.auth.uid
          && request.resource.data.keys().hasOnly(['de', 'para', 'ses', 'tipo', 'datos'])
          && request.resource.data.datos.size() <= 20000;
        allow read, delete: if request.auth != null && resource.data.para == request.auth.uid;
      }
    }
  }
}
```

</details>

## 🗺️ Próximas mejoras

- Torneos.
- Préstamo de monedas entre amigos.
- Ranking de jugadores.

## 👤 Autor

**Angel Rafael Caldas Ocmín** · [@angelcaldasdev](https://github.com/angelcaldasdev)

© 2026 Poker Friends. Todos los derechos reservados. · Hecho por **ArcoDev**