# Contador de Puntos - Torneo

Una aplicación web elegante y minimalista para llevar el puntaje de juegos con amigos, completa con historial de cambios, modo torneo y optimizada para móviles.

## Características

- 📊 **Historial Completo**: Rastrea cada cambio de puntuación, nombre y estado
- 🏆 **Modo Torneo**: Elimina jugadores y detecta ganadores automáticamente
- ⚫ **Tema Minimalista Negro**: Diseño elegante con acentos neón
- 📱 **Totalmente Responsive**: Optimizado para teléfonos y tablets
- 💾 **Persistencia Local**: Los datos se guardan en el navegador
- ✨ **Interfaz Intuitiva**: Fácil de usar para cualquiera

## Archivos

- `index.html` - Estructura HTML
- `style.css` - Estilos CSS con tema oscuro minimalista
- `script.js` - Lógica de la aplicación con historial y modo torneo
- `README.md` - Este archivo

## Uso Local

1. Clona o descarga este repositorio
2. Abre `index.html` en cualquier navegador web
3. ¡Disfruta contando puntos con tus amigos!

## Despliegue en Línea

Para hacer que tus amigos puedan acceder desde sus teléfonos:

### Opción 1: GitHub Pages (Recomendado)
1. Sube estos archivos a un repositorio de GitHub
2. Ve a Settings → Pages
3. Selecciona la rama main y la carpeta / (root)
4. GitHub te dará una URL como `https://tuusuario.github.io/nombrerepo/`

### Opción 2: Netlify (Arrastra y Suelta)
1. Ve a [netlify.com/drop](https://app.netlify.com/drop)
2. Arrastra la carpeta completa al área marcada
3. Netlify te dará una URL personalizada

### Opción 3: Vercel
1. Instala Vercel CLI: `npm i -g vercel`
2. Desde la carpeta del proyecto: `vercel`
3. Sigue las instrucciones en pantalla

## Personalización

Para cambiar el puntaje ganador del torneo, busca en `script.js`:
```javascript
// Example winning condition: first to 21 points wins
if (player.score >= 21) {
```

Cambia el `21` por cualquier otro número según tu juego.

## Historial de Cambios

Cada acción registra:
- Nombre del jugador
- Tipo de cambio (puntuación, reset, eliminación, cambio de nombre)
- Valor del cambio
- Nueva puntuación
- Timestamp exacto

## Soporte

Si tienes alguna pregunta o sugerencia para mejorar la aplicación, no dudes en abrir un issue o contribuir al proyecto.

¡Que disfrutes tus juegos con friends!