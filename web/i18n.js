/* ============================================================
   REAVIVA — Internacionalización (i18n)
   Idiomas: es (defecto), en, pt, fr
   Uso: t('clave') en JS · data-i18n="clave" en HTML ·
        data-i18n-ph="clave" para placeholders
   ============================================================ */
const I18N_LANGS = [
  { code: "es", flag: "🇪🇸", name: "Español" },
  { code: "en", flag: "🇺🇸", name: "English" },
  { code: "pt", flag: "🇧🇷", name: "Português" },
  { code: "fr", flag: "🇫🇷", name: "Français" },
];

const I18N = {
es: {
/* ---------- navegación / landing ---------- */
"nav.program": "Programa", "nav.prices": "Precios", "nav.faq": "Preguntas", "nav.login": "Entrar",
"hero.eyebrow": "De los creadores de @reavivatufe",
"hero.title": "30 días para <em>soltar el dolor</em> y recuperar tu paz",
"hero.lead": "Un programa diario guiado de sanación emocional: cada día un caso, una reflexión, un ejercicio y una acción concreta. Sin prisa, sin culpa, a tu ritmo.",
"hero.cta_start": "Empezar gratis →", "hero.cta_program": "Ver el programa",
"hero.note": "7 días gratis · Sin tarjeta · Cancela cuando quieras",
"hero.share": "📤 Compartir con alguien que lo necesite",
"hero.stat1n": "30", "hero.stat1t": "días guiados",
"hero.stat2n": "6", "hero.stat2t": "etapas de sanación",
"hero.stat3n": "42k+", "hero.stat3t": "seguidores en la comunidad",
"how.title": "¿Cómo funciona?",
"how.sub": "Un camino claro, un día a la vez. Sin terapias eternas ni consejos vacíos.",
"how.1t": "1. Lee el día", "how.1d": "Cada mañana recibes el contenido del día: un caso real como los de nuestros videos, una reflexión directa y un ejercicio por escrito.",
"how.2t": "2. Haz el ejercicio", "how.2d": "Escribir ordena lo que la mente enreda. Los ejercicios son la parte más importante del proceso.",
"how.3t": "3. Actúa y avanza", "how.3d": "Una acción pequeña y concreta cada día. Marca tu progreso, mantén tu racha y mira cuánto avanzas.",
"prog.title": "El programa de 30 días",
"prog.sub": "Seis etapas que te llevan del dolor a tu nuevo comienzo.",
"prog.cta": "Quiero empezar mis 7 días gratis",
"testi.title": "Lo que encontrarás dentro",
"testi.sub": "Un proceso guiado, honesto y a tu ritmo. Sin promesas mágicas.",
"prices.title": "Elige tu plan",
"prices.sub": "Empieza gratis. Actualiza cuando estés listo/a.",
"faq.title": "Preguntas frecuentes",
"footer.made": "De los creadores de", "footer.rights": "© 2026 Reaviva Tu Fe. Todos los derechos reservados. · Contenido 100% original.",
"footer.lang": "🌍 Idioma:", "footer.terms": "Términos", "footer.privacy": "Privacidad", "footer.contact": "Contacto",
/* ---------- auth ---------- */
"auth.welcome": "Bienvenido/a de nuevo 💛",
"auth.tab_login": "Entrar", "auth.tab_signup": "Crear cuenta",
"auth.ph_email": "tu@correo.com", "auth.ph_pass": "Tu contraseña",
"auth.ph_name": "Tu nombre", "auth.ph_newpass": "Crea una contraseña (mín. 6 caracteres)",
"auth.ph_confirmpass": "Confirma tu contraseña",
"auth.btn_login": "Entrar →", "auth.btn_signup": "Crear mi cuenta gratis →",
"auth.birthdate": "Fecha de nacimiento",
"auth.day": "Día", "auth.month": "Mes", "auth.year": "Año",
"auth.under18": "Debes tener al menos 18 años para registrarte.",
"auth.birthdate_invalid": "Selecciona una fecha de nacimiento válida.",
"auth.free_note": "7 días gratis. Sin tarjeta. Solo tu cuenta para guardar tu progreso.",
"auth.terms": "Al continuar aceptas nuestros términos. Podrás cancelar cuando quieras.",
"auth.check_email": "📧 Revisa tu correo",
"auth.check_email_d": "Te enviamos un enlace de verificación. Haz clic en él para activar tu cuenta.",
"auth.verified": "¡Cuenta confirmada! 🎉", "auth.verified_d": "Tu correo fue verificado. Ya puedes entrar.",
/* ---------- pestañas ---------- */
"tab.today": "Hoy", "tab.program": "Programa", "tab.diary": "Diario", "tab.progress": "Progreso", "tab.games": "Juegos",
"tab.community": "Comunidad", "tab.dm": "Privados", "tab.profile": "Perfil", "tab.admin": "Admin",
/* ---------- chat ---------- */
"chat.title": "💬 Comunidad",
"chat.group_win": "💬 Chat grupal",
"chat.ph": "Escribe un mensaje…",
"chat.send": "➤", "chat.photo": "📷", "chat.emoji": "😊", "chat.topic": "＋ Tema",
"chat.online": "en línea", "chat.nobody": "Nadie en línea",
"chat.muted_note": "🔇 Solo puedes ver los mensajes. Tu capacidad de escribir está deshabilitada.",
"chat.upgrade_photo": "Actualiza tu plan 💎 para enviar fotos",
"chat.upgrade_link": "Actualiza tu plan 💎 para compartir enlaces",
"chat.upgrade_topic": "Actualiza tu plan 💎 para crear temas",
"chat.strike1": "🚩 Contenido no permitido. Te quedan 2 intentos.",
"chat.strike2": "🚩 Contenido no permitido. Te queda 1 intento.",
"chat.muted": "🚩 Se deshabilitó tu capacidad de escribir en el chat. Solo puedes ver los mensajes.",
"chat.no_rv": "💰 Necesitas RV para compartir enlaces. Recarga aquí.",
"chat.link_blocked": "🔒 Por tu seguridad, solo se permiten links de páginas verificadas.",
"chat.only_text": "💎 Esta función es para miembros con plan. Solo puedes enviar texto.",
"chat.no_voice": "No se permiten mensajes de voz en el chat grupal 🚫",
"chat.photo_sent": "¡Foto enviada! Se eliminará en 30 segundos ⏳",
"chat.sending_photo": "Enviando foto… 📷",
"chat.safe_space": "Um espaço seguro. Somos todos anônimos aqui 💛",
"chat.publish": "Publicar 💛",
"chat.safety_note": "Para sua segurança, não compartilhe e-mails nem telefones.",
"chat.safe_space": "Un espacio seguro. Todos somos anónimos aquí 💛",
"chat.publish": "Publicar 💛",
"chat.safety_note": "Por tu seguridad, no compartas correos ni números de teléfono.",
/* ---------- DM ---------- */
"dm.title": "✉️ Mensajes privados",
"dm.empty": "Sin mensajes todavía. ¡Saluda! 👋",
"dm.ph": "Escribe un mensaje privado…",
"dm.expires": "⏳ Los mensajes se eliminan en 48h",
"dm.expires_in": "⏳ Se eliminan en",
"dm.upgrade_title": "Actualiza a un plan anual 💎",
"dm.upgrade_dmlimit": "Actualiza tu plan para conversar con más personas 💎",
"dm.upgrade_btn": "Actualizar mi plan",
"react.like": "Me gusta", "react.dislike": "No me gusta",
"dm.only_plan": "Los mensajes privados son para miembros con plan 💎",
"dm.is_you": "Ese eres tú 😄",
"dm.voice_limit": "Máximo 2 minutos de audio 🎤",
"dm.file_only_annual": "Los archivos adjuntos son exclusivos del plan anual 💎",
"dm.video_only_annual": "Las videollamadas son exclusivas del plan anual 💎",
"dm.join_call": "Unirse a la videollamada 📹",
"dm.voice_msg": "🎤 Mensaje de voz",
"dm.mic_error": "No se pudo acceder al micrófono 🎤", "dm.file_types": "Solo se permiten PDF, DOC, DOCX y TXT 📎", "dm.file_big": "El archivo es muy grande (máx 10MB) 📎",
"dm.win_min": "Minimizar", "dm.win_close": "Cerrar", "dm.win_ph": "Escribe un mensaje…", "dm.win_user": "Usuario",
/* ---------- perfil ---------- */
"profile.title": "Mi perfil",
"profile.day_of": "Día {d} de 30",
"profile.plan_free": "Sin plan", "profile.plan_monthly": "Plan mensual", "profile.plan_annual": "Plan anual",
"profile.logout": "Salir", "profile.upgrade": "Actualizar plan 💎",
"profile.share": "📤 Compartir Reaviva tu Fe",
/* ---------- modales ---------- */
"m.paywall_t": "🔓 Continúa tu proceso",
"m.paywall_d": "Los primeros 7 días son gratis. Desbloquea los 30 días completos, tu diario ilimitado y tu seguimiento de progreso.",
"m.paywall_m": "$4.99/mes — Empezar", "m.paywall_y": "$39.99/año — Ahorra 33%",
"m.paywall_no": "Ahora no",
"m.rv_t": "💰 Recargar RV",
"m.rv_d": "Con RV puedes compartir enlaces y fotos en el chat.",
"m.rv_rate": "10 RV = 5 publicaciones",
"m.rv_rate_free": "10 RV = 3 publicaciones",
"m.rv_buy": "Comprar",
"m.rv_pack1": "120 RV", "m.rv_pack2": "300 RV", "m.rv_pack3": "700 RV",
"m.rv_popular": "Más popular", "m.rv_best": "Mejor valor",
"m.rv_added": "¡{n} RV agregados! 💰 Tienes {t} RV.",
"m.share_t": "📤 Compartir Reaviva tu Fe",
"m.share_d": "¿Conoces a alguien que necesite sanar su corazón? Comparte Reaviva tu Fe.",
"m.share_copy": "Copiar link",
"m.share_copied": "¡Link copiado! 📋",
"share.msg": "🌅 ¿Sientes que tu corazón necesita sanar? Descubrí Reaviva tu Fe, un programa de 30 días que me está ayudando a soltar el dolor y recuperar mi paz. ¡Tienes 7 días gratis! 💛",
"m.topic_t": "Crear tema",
"m.topic_ph": "Nombre del tema…",
"m.topic_create": "Crear",
"m.topic_hint": "Los temas duran 2 horas.",
/* ---------- tour ---------- */
"tour.1t": "¡Bienvenido/a a Reaviva tu Fe! 🎉", "tour.1d": "Tu espacio de sanación emocional. Te mostramos lo esencial en 30 segundos.",
"tour.2t": "📅 Tu programa de 30 días", "tour.2d": "Cada día un caso, una reflexión y un ejercicio. Marca tu progreso día a día.",
"tour.3t": "💬 Chat de la comunidad", "tour.3d": "Conversa con personas en tu mismo proceso. Todos aparecen con iniciales, nunca nombres reales.",
"tour.4t": "💰 Moneda RV", "tour.4d": "Con RV puedes compartir enlaces e imágenes en el chat. Recarga desde $12.",
"tour.5t": "⭐ Tu perfil y planes", "tour.5d": "Sube tu foto, sigue tu progreso y actualiza tu plan cuando quieras.",
"tour.next": "Siguiente →", "tour.skip": "Omitir", "tour.done": "¡Empezar! 💛",
/* ---------- comunes ---------- */
"c.save": "Guardar", "c.cancel": "Cancelar", "c.send": "Enviar", "c.close": "Cerrar ✕",
"c.back": "←", "c.loading": "Cargando…", "c.error": "Error: ",
"c.confirm": "Confirmar", "c.delete": "Eliminar", "c.edit": "Editar",
/* ---------- toasts ---------- */
"t.welcome_back": "¡Bienvenido/a de nuevo! 💛",
"t.account_created": "¡Cuenta creada! Revisa tu correo 📧",
"t.day_done": "¡Día {d} completado! 💛",
"t.diary_saved": "Guardado en tu diario 💛",
"t.write_something": "Escribe algo para compartir 💛",
"t.payment_cancel": "Pago cancelado.",
"t.payment_ok": "¡Pago recibido! Activando tu membresía… 💛",
"alb.title": "📸 Álbumes",
"alb.create": "＋ Crear álbum",
"alb.new_title": "Título del álbum",
"alb.new_ph": "Ej: Mis recuerdos",
"alb.save": "Guardar", "alb.cancel": "Cancelar",
"alb.empty": "Aún no tienes álbumes. ¡Crea el primero! 📸",
"alb.photos": "fotos", "alb.add_photos": "＋ Agregar fotos",
"alb.delete": "Eliminar", "alb.delete_album": "Eliminar álbum",
"alb.confirm_del_album": "¿Eliminar este álbum con todas sus fotos?",
"alb.confirm_del_photo": "¿Eliminar esta foto?",
"alb.max_albums": "Máximo 6 álbumes por usuario",
"alb.max_photos": "Máximo 50 fotos por álbum",
"alb.added": "Foto agregada ✅", "alb.created": "Álbum creado ✅",
"alb.deleted": "Eliminado ✅", "alb.view": "Ver álbum",
"alb.back": "← Álbumes", "alb.readonly": "Álbumes",
"flag.tip": "Al darle click se enviará advertencia a este usuario para no seguir en lo que está haciendo",
"flag.confirm": "¿Enviar advertencia a este usuario?",
"flag.sent": "Advertencia enviada ⚠️",
"flag.self": "No puedes reportarte a ti mismo",
"flag.admin": "No puedes reportar al administrador",
"flag.already": "Ya enviaste una advertencia a este usuario",
"flag.disabled_msg": "Tu cuenta está deshabilitada para chatear por múltiples advertencias. 🚩",
"t.member_active": "¡Membresía activa! 💛",
},
en: {
/* ---------- navigation / landing ---------- */
"nav.program": "Program", "nav.prices": "Pricing", "nav.faq": "FAQ", "nav.login": "Log in",
"hero.eyebrow": "From the creators of @reavivatufe",
"hero.title": "30 days to <em>let go of the pain</em> and reclaim your peace",
"hero.lead": "A guided daily emotional healing program: each day a case study, a reflection, an exercise and one concrete action. No rush, no guilt, at your own pace.",
"hero.cta_start": "Start free →", "hero.cta_program": "See the program",
"hero.note": "7 days free · No credit card · Cancel anytime",
"hero.share": "📤 Share with someone who needs it",
"hero.stat1n": "30", "hero.stat1t": "guided days",
"hero.stat2n": "6", "hero.stat2t": "healing stages",
"hero.stat3n": "42k+", "hero.stat3t": "community followers",
"how.title": "How does it work?",
"how.sub": "A clear path, one day at a time. No endless therapy or empty advice.",
"how.1t": "1. Read the day", "how.1d": "Each morning you get the day's content: a real case like the ones in our videos, a straight-talking reflection and a written exercise.",
"how.2t": "2. Do the exercise", "how.2d": "Writing untangles what the mind knots up. The exercises are the most important part of the process.",
"how.3t": "3. Act and move forward", "how.3d": "One small, concrete action each day. Track your progress, keep your streak and see how far you've come.",
"prog.title": "The 30-day program",
"prog.sub": "Six stages that take you from pain to your new beginning.",
"prog.cta": "I want my 7 free days",
"testi.title": "What you will find inside",
"testi.sub": "A guided, honest process at your own pace. No magic promises.",
"prices.title": "Choose your plan",
"prices.sub": "Start free. Upgrade when you're ready.",
"faq.title": "Frequently asked questions",
"footer.made": "From the creators of", "footer.rights": "© 2026 Reaviva Tu Fe. All rights reserved. · 100% original content.",
"footer.lang": "🌍 Language:", "footer.terms": "Terms", "footer.privacy": "Privacy", "footer.contact": "Contact",
/* ---------- auth ---------- */
"auth.welcome": "Welcome back 💛",
"auth.tab_login": "Log in", "auth.tab_signup": "Create account",
"auth.ph_email": "you@email.com", "auth.ph_pass": "Your password",
"auth.ph_name": "Your name", "auth.ph_newpass": "Create a password (min. 6 characters)",
"auth.ph_confirmpass": "Confirm your password",
"auth.btn_login": "Log in →", "auth.btn_signup": "Create my free account →",
"auth.birthdate": "Date of birth",
"auth.day": "Day", "auth.month": "Month", "auth.year": "Year",
"auth.under18": "You must be at least 18 years old to register.",
"auth.birthdate_invalid": "Select a valid date of birth.",
"auth.free_note": "7 days free. No credit card. Just your account to save your progress.",
"auth.terms": "By continuing you accept our terms. You can cancel anytime.",
"auth.check_email": "📧 Check your email",
"auth.check_email_d": "We sent you a verification link. Click it to activate your account.",
"auth.verified": "Account confirmed! 🎉", "auth.verified_d": "Your email was verified. You can now log in.",
/* ---------- tabs ---------- */
"tab.today": "Today", "tab.program": "Program", "tab.diary": "Journal", "tab.progress": "Progress", "tab.games": "Games",
"tab.community": "Community", "tab.dm": "Private", "tab.profile": "Profile", "tab.admin": "Admin",
/* ---------- chat ---------- */
"chat.title": "💬 Community",
"chat.group_win": "💬 Group chat",
"chat.ph": "Write a message…",
"chat.send": "➤", "chat.photo": "📷", "chat.emoji": "😊", "chat.topic": "＋ Topic",
"chat.online": "online", "chat.nobody": "Nobody online",
"chat.muted_note": "🔇 You can only view messages. Your writing ability is disabled.",
"chat.upgrade_photo": "Upgrade your plan 💎 to send photos",
"chat.upgrade_link": "Upgrade your plan 💎 to share links",
"chat.upgrade_topic": "Upgrade your plan 💎 to create topics",
"chat.strike1": "🚩 Content not allowed. You have 2 attempts left.",
"chat.strike2": "🚩 Content not allowed. You have 1 attempt left.",
"chat.muted": "🚩 Your ability to write in the chat has been disabled. You can only view messages.",
"chat.no_rv": "💰 You need RV to share links. Recharge here.",
"chat.link_blocked": "🔒 For your safety, only links from verified pages are allowed.",
"chat.only_text": "💎 This feature is for plan members. You can only send text.",
"chat.no_voice": "Voice messages are not allowed in the group chat 🚫",
"chat.photo_sent": "Photo sent! It will be deleted in 30 seconds ⏳",
"chat.sending_photo": "Sending photo… 📷",
"chat.safe_space": "A safe space. We're all anonymous here 💛",
"chat.publish": "Post 💛",
"chat.safety_note": "For your safety, don't share emails or phone numbers.",
/* ---------- DM ---------- */
"dm.title": "✉️ Private messages",
"dm.empty": "No messages yet. Say hi! 👋",
"dm.ph": "Write a private message…",
"dm.expires": "⏳ Messages are deleted after 48h",
"dm.expires_in": "⏳ Deleted in",
"dm.upgrade_title": "Upgrade to an annual plan 💎",
"dm.upgrade_dmlimit": "Upgrade your plan to chat with more people 💎",
"dm.upgrade_btn": "Upgrade my plan",
"react.like": "Like", "react.dislike": "Dislike",
"dm.only_plan": "Private messages are for plan members 💎",
"dm.is_you": "That's you 😄",
"dm.voice_limit": "Maximum 2 minutes of audio 🎤",
"dm.file_only_annual": "File attachments are exclusive to the annual plan 💎",
"dm.video_only_annual": "Video calls are exclusive to the annual plan 💎",
"dm.join_call": "Join the video call 📹",
"dm.voice_msg": "🎤 Voice message",
"dm.mic_error": "Could not access the microphone 🎤", "dm.file_types": "Only PDF, DOC, DOCX and TXT allowed 📎", "dm.file_big": "File too large (max 10MB) 📎",
"dm.win_min": "Minimize", "dm.win_close": "Close", "dm.win_ph": "Write a message…", "dm.win_user": "User",
/* ---------- profile ---------- */
"profile.title": "My profile",
"profile.day_of": "Day {d} of 30",
"profile.plan_free": "No plan", "profile.plan_monthly": "Monthly plan", "profile.plan_annual": "Annual plan",
"profile.logout": "Log out", "profile.upgrade": "Upgrade plan 💎",
"profile.share": "📤 Share Reaviva tu Fe",
/* ---------- modals ---------- */
"m.paywall_t": "🔓 Continue your process",
"m.paywall_d": "The first 7 days are free. Unlock all 30 days, your unlimited journal and progress tracking.",
"m.paywall_m": "$4.99/mo — Start", "m.paywall_y": "$39.99/yr — Save 33%",
"m.paywall_no": "Not now",
"m.rv_t": "💰 Recharge RV",
"m.rv_d": "With RV you can share links and photos in the chat.",
"m.rv_rate": "10 RV = 5 posts",
"m.rv_rate_free": "10 RV = 3 posts",
"m.rv_buy": "Buy",
"m.rv_pack1": "120 RV", "m.rv_pack2": "300 RV", "m.rv_pack3": "700 RV",
"m.rv_popular": "Most popular", "m.rv_best": "Best value",
"m.rv_added": "{n} RV added! 💰 You have {t} RV.",
"m.share_t": "📤 Share Reaviva tu Fe",
"m.share_d": "Know someone who needs to heal their heart? Share Reaviva tu Fe.",
"m.share_copy": "Copy link",
"m.share_copied": "Link copied! 📋",
"share.msg": "🌅 Does your heart need healing? I found Reaviva tu Fe, a 30-day program that's helping me let go of the pain and reclaim my peace. You get 7 days free! 💛",
"m.topic_t": "Create topic",
"m.topic_ph": "Topic name…",
"m.topic_create": "Create",
"m.topic_hint": "Topics last 2 hours.",
/* ---------- tour ---------- */
"tour.1t": "Welcome to Reaviva tu Fe! 🎉", "tour.1d": "Your emotional healing space. We'll show you the essentials in 30 seconds.",
"tour.2t": "📅 Your 30-day program", "tour.2d": "Each day a case study, a reflection and an exercise. Track your progress day by day.",
"tour.3t": "💬 Community chat", "tour.3d": "Chat with people on the same journey. Everyone appears with initials, never real names.",
"tour.4t": "💰 RV currency", "tour.4d": "With RV you can share links and images in the chat. Recharge from $12.",
"tour.5t": "⭐ Your profile & plans", "tour.5d": "Upload your photo, track your progress and upgrade your plan anytime.",
"tour.next": "Next →", "tour.skip": "Skip", "tour.done": "Let's start! 💛",
/* ---------- common ---------- */
"c.save": "Save", "c.cancel": "Cancel", "c.send": "Send", "c.close": "Close ✕",
"c.back": "←", "c.loading": "Loading…", "c.error": "Error: ",
"c.confirm": "Confirm", "c.delete": "Delete", "c.edit": "Edit",
/* ---------- toasts ---------- */
"t.welcome_back": "Welcome back! 💛",
"t.account_created": "Account created! Check your email 📧",
"t.day_done": "Day {d} completed! 💛",
"t.diary_saved": "Saved to your journal 💛",
"t.write_something": "Write something to share 💛",
"t.payment_cancel": "Payment cancelled.",
"t.payment_ok": "Payment received! Activating your membership… 💛",
"alb.title": "📸 Albums",
"alb.create": "＋ Create album",
"alb.new_title": "Album title",
"alb.new_ph": "E.g.: My memories",
"alb.save": "Save", "alb.cancel": "Cancel",
"alb.empty": "No albums yet. Create the first one! 📸",
"alb.photos": "photos", "alb.add_photos": "＋ Add photos",
"alb.delete": "Delete", "alb.delete_album": "Delete album",
"alb.confirm_del_album": "Delete this album with all its photos?",
"alb.confirm_del_photo": "Delete this photo?",
"alb.max_albums": "Maximum 6 albums per user",
"alb.max_photos": "Maximum 50 photos per album",
"alb.added": "Photo added ✅", "alb.created": "Album created ✅",
"alb.deleted": "Deleted ✅", "alb.view": "View album",
"alb.back": "← Albums", "alb.readonly": "Albums",
"flag.tip": "Clicking will send a warning to this user to stop what they are doing",
"flag.confirm": "Send a warning to this user?",
"flag.sent": "Warning sent ⚠️",
"flag.self": "You cannot report yourself",
"flag.admin": "You cannot report the administrator",
"flag.already": "You already sent a warning to this user",
"flag.disabled_msg": "Your account is disabled from chatting due to multiple warnings. 🚩",
"t.member_active": "Membership active! 💛",
},
pt: {
/* ---------- navegação / landing ---------- */
"nav.program": "Programa", "nav.prices": "Preços", "nav.faq": "Perguntas", "nav.login": "Entrar",
"hero.eyebrow": "Dos criadores de @reavivatufe",
"hero.title": "30 dias para <em>soltar a dor</em> e recuperar sua paz",
"hero.lead": "Um programa diário guiado de cura emocional: a cada dia um caso, uma reflexão, um exercício e uma ação concreta. Sem pressa, sem culpa, no seu ritmo.",
"hero.cta_start": "Começar grátis →", "hero.cta_program": "Ver o programa",
"hero.note": "7 dias grátis · Sem cartão · Cancele quando quiser",
"hero.share": "📤 Compartilhar com quem precisa",
"hero.stat1n": "30", "hero.stat1t": "dias guiados",
"hero.stat2n": "6", "hero.stat2t": "etapas de cura",
"hero.stat3n": "42k+", "hero.stat3t": "seguidores na comunidade",
"how.title": "Como funciona?",
"how.sub": "Um caminho claro, um dia de cada vez. Sem terapias eternas nem conselhos vazios.",
"how.1t": "1. Leia o dia", "how.1d": "Cada manhã você recebe o conteúdo do dia: um caso real como os dos nossos vídeos, uma reflexão direta e um exercício escrito.",
"how.2t": "2. Faça o exercício", "how.2d": "Escrever organiza o que a mente embaralha. Os exercícios são a parte mais importante do processo.",
"how.3t": "3. Aja e avance", "how.3d": "Uma ação pequena e concreta por dia. Marque seu progresso, mantenha sua sequência e veja o quanto avançou.",
"prog.title": "O programa de 30 dias",
"prog.sub": "Seis etapas que levam você da dor ao seu novo começo.",
"prog.cta": "Quero meus 7 dias grátis",
"testi.title": "O que você encontrará dentro",
"testi.sub": "Um processo guiado, honesto e no seu ritmo. Sem promessas mágicas.",
"prices.title": "Escolha seu plano",
"prices.sub": "Comece grátis. Atualize quando estiver pronto/a.",
"faq.title": "Perguntas frequentes",
"footer.made": "Dos criadores de", "footer.rights": "© 2026 Reaviva Tu Fe. Todos os direitos reservados. · Conteúdo 100% original.",
"footer.lang": "🌍 Idioma:", "footer.terms": "Termos", "footer.privacy": "Privacidade", "footer.contact": "Contato",
/* ---------- auth ---------- */
"auth.welcome": "Bem-vindo/a de volta 💛",
"auth.tab_login": "Entrar", "auth.tab_signup": "Criar conta",
"auth.ph_email": "voce@email.com", "auth.ph_pass": "Sua senha",
"auth.ph_name": "Seu nome", "auth.ph_newpass": "Crie uma senha (mín. 6 caracteres)",
"auth.ph_confirmpass": "Confirme sua senha",
"auth.btn_login": "Entrar →", "auth.btn_signup": "Criar minha conta grátis →",
"auth.birthdate": "Data de nascimento",
"auth.day": "Dia", "auth.month": "Mês", "auth.year": "Ano",
"auth.under18": "Você deve ter pelo menos 18 anos para se registrar.",
"auth.birthdate_invalid": "Selecione uma data de nascimento válida.",
"auth.free_note": "7 dias grátis. Sem cartão. Só sua conta para salvar seu progresso.",
"auth.terms": "Ao continuar você aceita nossos termos. Pode cancelar quando quiser.",
"auth.check_email": "📧 Verifique seu e-mail",
"auth.check_email_d": "Enviamos um link de verificação. Clique nele para ativar sua conta.",
"auth.verified": "Conta confirmada! 🎉", "auth.verified_d": "Seu e-mail foi verificado. Já pode entrar.",
/* ---------- abas ---------- */
"tab.today": "Hoje", "tab.program": "Programa", "tab.diary": "Diário", "tab.progress": "Progresso", "tab.games": "Jogos",
"tab.community": "Comunidade", "tab.dm": "Privados", "tab.profile": "Perfil", "tab.admin": "Admin",
/* ---------- chat ---------- */
"chat.title": "💬 Comunidade",
"chat.group_win": "💬 Chat em grupo",
"chat.ph": "Escreva uma mensagem…",
"chat.send": "➤", "chat.photo": "📷", "chat.emoji": "😊", "chat.topic": "＋ Tópico",
"chat.online": "online", "chat.nobody": "Ninguém online",
"chat.muted_note": "🔇 Você só pode ver as mensagens. Sua capacidade de escrever está desabilitada.",
"chat.upgrade_photo": "Atualize seu plano 💎 para enviar fotos",
"chat.upgrade_link": "Atualize seu plano 💎 para compartilhar links",
"chat.upgrade_topic": "Atualize seu plano 💎 para criar tópicos",
"chat.strike1": "🚩 Conteúdo não permitido. Restam 2 tentativas.",
"chat.strike2": "🚩 Conteúdo não permitido. Resta 1 tentativa.",
"chat.muted": "🚩 Sua capacidade de escrever no chat foi desabilitada. Você só pode ver as mensagens.",
"chat.no_rv": "💰 Você precisa de RV para compartilhar links. Recarregue aqui.",
"chat.link_blocked": "🔒 Para sua segurança, só são permitidos links de páginas verificadas.",
"chat.only_text": "💎 Este recurso é para membros com plano. Você só pode enviar texto.",
"chat.no_voice": "Mensagens de voz não são permitidas no chat em grupo 🚫",
"chat.photo_sent": "Foto enviada! Será excluída em 30 segundos ⏳",
"chat.sending_photo": "Enviando foto… 📷",
"chat.safe_space": "Um espaço seguro. Somos todos anônimos aqui 💛",
"chat.publish": "Publicar 💛",
"chat.safety_note": "Para sua segurança, não compartilhe e-mails nem telefones.",
"chat.safe_space": "Un espacio seguro. Todos somos anónimos aquí 💛",
"chat.publish": "Publicar 💛",
"chat.safety_note": "Por tu seguridad, no compartas correos ni números de teléfono.",
/* ---------- DM ---------- */
"dm.title": "✉️ Mensagens privadas",
"dm.empty": "Sem mensagens ainda. Diga oi! 👋",
"dm.ph": "Escreva uma mensagem privada…",
"dm.expires": "⏳ As mensagens são excluídas em 48h",
"dm.expires_in": "⏳ Excluídas em",
"dm.upgrade_title": "Atualize para o plano anual 💎",
"dm.upgrade_dmlimit": "Atualize seu plano para conversar com mais pessoas 💎",
"dm.upgrade_btn": "Atualizar meu plano",
"react.like": "Gostei", "react.dislike": "Não gostei",
"dm.only_plan": "Mensagens privadas são para membros com plano 💎",
"dm.is_you": "Esse é você 😄",
"dm.voice_limit": "Máximo 2 minutos de áudio 🎤",
"dm.file_only_annual": "Anexos de arquivo são exclusivos do plano anual 💎",
"dm.video_only_annual": "Videochamadas são exclusivas do plano anual 💎",
"dm.join_call": "Entrar na videochamada 📹",
"dm.voice_msg": "🎤 Mensagem de voz",
"dm.mic_error": "Não foi possível acessar o microfone 🎤", "dm.file_types": "Somente PDF, DOC, DOCX e TXT 📎", "dm.file_big": "Arquivo muito grande (máx 10MB) 📎",
"dm.win_min": "Minimizar", "dm.win_close": "Fechar", "dm.win_ph": "Escreva uma mensagem…", "dm.win_user": "Usuário",
/* ---------- perfil ---------- */
"profile.title": "Meu perfil",
"profile.day_of": "Dia {d} de 30",
"profile.plan_free": "Sem plano", "profile.plan_monthly": "Plano mensal", "profile.plan_annual": "Plano anual",
"profile.logout": "Sair", "profile.upgrade": "Atualizar plano 💎",
"profile.share": "📤 Compartilhar Reaviva tu Fe",
/* ---------- modais ---------- */
"m.paywall_t": "🔓 Continue seu processo",
"m.paywall_d": "Os primeiros 7 dias são grátis. Desbloqueie os 30 dias completos, seu diário ilimitado e o acompanhamento do progresso.",
"m.paywall_m": "$4.99/mês — Começar", "m.paywall_y": "$39.99/ano — Economize 33%",
"m.paywall_no": "Agora não",
"m.rv_t": "💰 Recarregar RV",
"m.rv_d": "Com RV você pode compartilhar links e fotos no chat.",
"m.rv_rate": "10 RV = 5 publicações",
"m.rv_rate_free": "10 RV = 3 publicações",
"m.rv_buy": "Comprar",
"m.rv_pack1": "120 RV", "m.rv_pack2": "300 RV", "m.rv_pack3": "700 RV",
"m.rv_popular": "Mais popular", "m.rv_best": "Melhor valor",
"m.rv_added": "{n} RV adicionados! 💰 Você tem {t} RV.",
"m.share_t": "📤 Compartilhar Reaviva tu Fe",
"m.share_d": "Conhece alguém que precisa curar o coração? Compartilhe o Reaviva tu Fe.",
"m.share_copy": "Copiar link",
"m.share_copied": "Link copiado! 📋",
"share.msg": "🌅 Seu coração precisa de cura? Descobri o Reaviva tu Fe, um programa de 30 dias que está me ajudando a soltar a dor e recuperar minha paz. Você tem 7 dias grátis! 💛",
"m.topic_t": "Criar tópico",
"m.topic_ph": "Nome do tópico…",
"m.topic_create": "Criar",
"m.topic_hint": "Os tópicos duram 2 horas.",
/* ---------- tour ---------- */
"tour.1t": "Bem-vindo/a ao Reaviva tu Fe! 🎉", "tour.1d": "Seu espaço de cura emocional. Mostramos o essencial em 30 segundos.",
"tour.2t": "📅 Seu programa de 30 dias", "tour.2d": "Cada dia um caso, uma reflexão e um exercício. Acompanhe seu progresso dia a dia.",
"tour.3t": "💬 Chat da comunidade", "tour.3d": "Converse com pessoas na mesma jornada. Todos aparecem com iniciais, nunca nomes reais.",
"tour.4t": "💰 Moeda RV", "tour.4d": "Com RV você pode compartilhar links e imagens no chat. Recarregue a partir de $12.",
"tour.5t": "⭐ Seu perfil e planos", "tour.5d": "Suba sua foto, acompanhe seu progresso e atualize seu plano quando quiser.",
"tour.next": "Próximo →", "tour.skip": "Pular", "tour.done": "Começar! 💛",
/* ---------- comuns ---------- */
"c.save": "Salvar", "c.cancel": "Cancelar", "c.send": "Enviar", "c.close": "Fechar ✕",
"c.back": "←", "c.loading": "Carregando…", "c.error": "Erro: ",
"c.confirm": "Confirmar", "c.delete": "Excluir", "c.edit": "Editar",
/* ---------- toasts ---------- */
"t.welcome_back": "Bem-vindo/a de volta! 💛",
"t.account_created": "Conta criada! Verifique seu e-mail 📧",
"t.day_done": "Dia {d} concluído! 💛",
"t.diary_saved": "Salvo no seu diário 💛",
"t.write_something": "Escreva algo para compartilhar 💛",
"t.payment_cancel": "Pagamento cancelado.",
"t.payment_ok": "Pagamento recebido! Ativando sua assinatura… 💛",
"alb.title": "📸 Álbuns",
"alb.create": "＋ Criar álbum",
"alb.new_title": "Título do álbum",
"alb.new_ph": "Ex.: Minhas lembranças",
"alb.save": "Salvar", "alb.cancel": "Cancelar",
"alb.empty": "Nenhum álbum ainda. Crie o primeiro! 📸",
"alb.photos": "fotos", "alb.add_photos": "＋ Adicionar fotos",
"alb.delete": "Excluir", "alb.delete_album": "Excluir álbum",
"alb.confirm_del_album": "Excluir este álbum com todas as fotos?",
"alb.confirm_del_photo": "Excluir esta foto?",
"alb.max_albums": "Máximo 6 álbuns por usuário",
"alb.max_photos": "Máximo 50 fotos por álbum",
"alb.added": "Foto adicionada ✅", "alb.created": "Álbum criado ✅",
"alb.deleted": "Excluído ✅", "alb.view": "Ver álbum",
"alb.back": "← Álbuns", "alb.readonly": "Álbuns",
"flag.tip": "Ao clicar, será enviado um aviso a este usuário para não continuar o que está fazendo",
"flag.confirm": "Enviar um aviso a este usuário?",
"flag.sent": "Aviso enviado ⚠️",
"flag.self": "Você não pode denunciar a si mesmo",
"flag.admin": "Você não pode denunciar o administrador",
"flag.already": "Você já enviou um aviso a este usuário",
"flag.disabled_msg": "Sua conta está desativada para conversar devido a múltiplos avisos. 🚩",
"t.member_active": "Assinatura ativa! 💛",
},
fr: {
/* ---------- navigation / landing ---------- */
"nav.program": "Programme", "nav.prices": "Tarifs", "nav.faq": "Questions", "nav.login": "Se connecter",
"hero.eyebrow": "Des créateurs de @reavivatufe",
"hero.title": "30 jours pour <em>lâcher la douleur</em> et retrouver votre paix",
"hero.lead": "Un programme quotidien guidé de guérison émotionnelle : chaque jour un cas, une réflexion, un exercice et une action concrète. Sans précipitation, sans culpabilité, à votre rythme.",
"hero.cta_start": "Commencer gratuitement →", "hero.cta_program": "Voir le programme",
"hero.note": "7 jours gratuits · Sans carte · Annulez quand vous voulez",
"hero.share": "📤 Partager avec quelqu'un qui en a besoin",
"hero.stat1n": "30", "hero.stat1t": "jours guidés",
"hero.stat2n": "6", "hero.stat2t": "étapes de guérison",
"hero.stat3n": "42k+", "hero.stat3t": "abonnés dans la communauté",
"how.title": "Comment ça marche ?",
"how.sub": "Un chemin clair, un jour à la fois. Sans thérapies interminables ni conseils vides.",
"how.1t": "1. Lisez le jour", "how.1d": "Chaque matin, vous recevez le contenu du jour : un cas réel comme dans nos vidéos, une réflexion directe et un exercice écrit.",
"how.2t": "2. Faites l'exercice", "how.2d": "Écrire démêle ce que l'esprit embrouille. Les exercices sont la partie la plus importante du processus.",
"how.3t": "3. Agissez et avancez", "how.3d": "Une petite action concrète chaque jour. Suivez votre progression, gardez votre série et voyez le chemin parcouru.",
"prog.title": "Le programme de 30 jours",
"prog.sub": "Six étapes qui vous mènent de la douleur à votre nouveau départ.",
"prog.cta": "Je veux mes 7 jours gratuits",
"testi.title": "Ce que tu trouveras dedans",
"testi.sub": "Un parcours guidé et honnête, à ton rythme. Sans promesses magiques.",
"prices.title": "Choisissez votre formule",
"prices.sub": "Commencez gratuitement. Passez au niveau supérieur quand vous êtes prêt(e).",
"faq.title": "Questions fréquentes",
"footer.made": "Des créateurs de", "footer.rights": "© 2026 Reaviva Tu Fe. Tous droits réservés. · Contenu 100% original.",
"footer.lang": "🌍 Langue :", "footer.terms": "Conditions", "footer.privacy": "Confidentialité", "footer.contact": "Contact",
/* ---------- auth ---------- */
"auth.welcome": "Bon retour 💛",
"auth.tab_login": "Se connecter", "auth.tab_signup": "Créer un compte",
"auth.ph_email": "vous@email.com", "auth.ph_pass": "Votre mot de passe",
"auth.ph_name": "Votre nom", "auth.ph_newpass": "Créez un mot de passe (min. 6 caractères)",
"auth.ph_confirmpass": "Confirmez votre mot de passe",
"auth.btn_login": "Se connecter →", "auth.btn_signup": "Créer mon compte gratuit →",
"auth.birthdate": "Date de naissance",
"auth.day": "Jour", "auth.month": "Mois", "auth.year": "Année",
"auth.under18": "Vous devez avoir au moins 18 ans pour vous inscrire.",
"auth.birthdate_invalid": "Sélectionnez une date de naissance valide.",
"auth.free_note": "7 jours gratuits. Sans carte. Juste votre compte pour sauvegarder votre progression.",
"auth.terms": "En continuant, vous acceptez nos conditions. Vous pouvez annuler à tout moment.",
"auth.check_email": "📧 Vérifiez votre e-mail",
"auth.check_email_d": "Nous vous avons envoyé un lien de vérification. Cliquez dessus pour activer votre compte.",
"auth.verified": "Compte confirmé ! 🎉", "auth.verified_d": "Votre e-mail a été vérifié. Vous pouvez vous connecter.",
/* ---------- onglets ---------- */
"tab.today": "Aujourd'hui", "tab.program": "Programme", "tab.diary": "Journal", "tab.progress": "Progrès", "tab.games": "Jeux",
"tab.community": "Communauté", "tab.dm": "Privés", "tab.profile": "Profil", "tab.admin": "Admin",
/* ---------- chat ---------- */
"chat.title": "💬 Communauté",
"chat.group_win": "💬 Chat de groupe",
"chat.ph": "Écrivez un message…",
"chat.send": "➤", "chat.photo": "📷", "chat.emoji": "😊", "chat.topic": "＋ Sujet",
"chat.online": "en ligne", "chat.nobody": "Personne en ligne",
"chat.muted_note": "🔇 Vous ne pouvez que voir les messages. Votre capacité d'écrire est désactivée.",
"chat.upgrade_photo": "Passez à une formule 💎 pour envoyer des photos",
"chat.upgrade_link": "Passez à une formule 💎 pour partager des liens",
"chat.upgrade_topic": "Passez à une formule 💎 pour créer des sujets",
"chat.strike1": "🚩 Contenu non autorisé. Il vous reste 2 tentatives.",
"chat.strike2": "🚩 Contenu non autorisé. Il vous reste 1 tentative.",
"chat.muted": "🚩 Votre capacité d'écrire dans le chat a été désactivée. Vous ne pouvez que voir les messages.",
"chat.no_rv": "💰 Vous avez besoin de RV pour partager des liens. Rechargez ici.",
"chat.link_blocked": "🔒 Pour votre sécurité, seuls les liens de pages vérifiées sont autorisés.",
"chat.only_text": "💎 Cette fonction est réservée aux membres. Vous ne pouvez envoyer que du texte.",
"chat.no_voice": "Les messages vocaux ne sont pas autorisés dans le chat de groupe 🚫",
"chat.photo_sent": "Photo envoyée ! Elle sera supprimée dans 30 secondes ⏳",
"chat.sending_photo": "Envoi de la photo… 📷",
"chat.safe_space": "Un espace sûr. Nous sommes tous anonymes ici 💛",
"chat.publish": "Publier 💛",
"chat.safety_note": "Pour votre sécurité, ne partagez ni e-mails ni numéros de téléphone.",
/* ---------- DM ---------- */
"dm.title": "✉️ Messages privés",
"dm.empty": "Aucun message pour l'instant. Dites bonjour ! 👋",
"dm.ph": "Écrivez un message privé…",
"dm.expires": "⏳ Les messages sont supprimés après 48h",
"dm.expires_in": "⏳ Supprimés dans",
"dm.upgrade_title": "Passez à la formule annuelle 💎",
"dm.upgrade_dmlimit": "Améliorez votre formule pour discuter avec plus de personnes 💎",
"dm.upgrade_btn": "Améliorer ma formule",
"react.like": "J'aime", "react.dislike": "Je n'aime pas",
"dm.only_plan": "Les messages privés sont réservés aux membres 💎",
"dm.is_you": "C'est vous 😄",
"dm.voice_limit": "Maximum 2 minutes d'audio 🎤",
"dm.file_only_annual": "Les pièces jointes sont exclusives à la formule annuelle 💎",
"dm.video_only_annual": "Les appels vidéo sont exclusifs à la formule annuelle 💎",
"dm.join_call": "Rejoindre l'appel vidéo 📹",
"dm.voice_msg": "🎤 Message vocal",
"dm.mic_error": "Impossible d'accéder au microphone 🎤", "dm.file_types": "Seuls PDF, DOC, DOCX et TXT sont autorisés 📎", "dm.file_big": "Fichier trop volumineux (max 10 Mo) 📎",
"dm.win_min": "Réduire", "dm.win_close": "Fermer", "dm.win_ph": "Écrivez un message…", "dm.win_user": "Utilisateur",
/* ---------- profil ---------- */
"profile.title": "Mon profil",
"profile.day_of": "Jour {d} sur 30",
"profile.plan_free": "Sans formule", "profile.plan_monthly": "Formule mensuelle", "profile.plan_annual": "Formule annuelle",
"profile.logout": "Déconnexion", "profile.upgrade": "Améliorer la formule 💎",
"profile.share": "📤 Partager Reaviva tu Fe",
/* ---------- modales ---------- */
"m.paywall_t": "🔓 Poursuivez votre processus",
"m.paywall_d": "Les 7 premiers jours sont gratuits. Débloquez les 30 jours complets, votre journal illimité et le suivi de progression.",
"m.paywall_m": "4,99 $/mois — Commencer", "m.paywall_y": "39,99 $/an — Économisez 33 %",
"m.paywall_no": "Pas maintenant",
"m.rv_t": "💰 Recharger les RV",
"m.rv_d": "Avec des RV, vous pouvez partager des liens et des photos dans le chat.",
"m.rv_rate": "10 RV = 5 publications",
"m.rv_rate_free": "10 RV = 3 publications",
"m.rv_buy": "Acheter",
"m.rv_pack1": "120 RV", "m.rv_pack2": "300 RV", "m.rv_pack3": "700 RV",
"m.rv_popular": "Le plus populaire", "m.rv_best": "Meilleur rapport",
"m.rv_added": "{n} RV ajoutés ! 💰 Vous avez {t} RV.",
"m.share_t": "📤 Partager Reaviva tu Fe",
"m.share_d": "Vous connaissez quelqu'un qui a besoin de guérir son cœur ? Partagez Reaviva tu Fe.",
"m.share_copy": "Copier le lien",
"m.share_copied": "Lien copié ! 📋",
"share.msg": "🌅 Votre cœur a besoin de guérir ? J'ai découvert Reaviva tu Fe, un programme de 30 jours qui m'aide à lâcher la douleur et à retrouver ma paix. Vous avez 7 jours gratuits ! 💛",
"m.topic_t": "Créer un sujet",
"m.topic_ph": "Nom du sujet…",
"m.topic_create": "Créer",
"m.topic_hint": "Les sujets durent 2 heures.",
/* ---------- visite ---------- */
"tour.1t": "Bienvenue sur Reaviva tu Fe ! 🎉", "tour.1d": "Votre espace de guérison émotionnelle. On vous montre l'essentiel en 30 secondes.",
"tour.2t": "📅 Votre programme de 30 jours", "tour.2d": "Chaque jour un cas, une réflexion et un exercice. Suivez votre progression jour après jour.",
"tour.3t": "💬 Chat de la communauté", "tour.3d": "Discutez avec des personnes sur le même chemin. Tout le monde apparaît avec des initiales, jamais de vrais noms.",
"tour.4t": "💰 Monnaie RV", "tour.4d": "Avec des RV, vous pouvez partager des liens et des images dans le chat. Rechargez dès 12 $.",
"tour.5t": "⭐ Votre profil et formules", "tour.5d": "Téléchargez votre photo, suivez votre progression et améliorez votre formule quand vous voulez.",
"tour.next": "Suivant →", "tour.skip": "Passer", "tour.done": "C'est parti ! 💛",
/* ---------- communs ---------- */
"c.save": "Enregistrer", "c.cancel": "Annuler", "c.send": "Envoyer", "c.close": "Fermer ✕",
"c.back": "←", "c.loading": "Chargement…", "c.error": "Erreur : ",
"c.confirm": "Confirmer", "c.delete": "Supprimer", "c.edit": "Modifier",
/* ---------- toasts ---------- */
"t.welcome_back": "Bon retour ! 💛",
"t.account_created": "Compte créé ! Vérifiez votre e-mail 📧",
"t.day_done": "Jour {d} terminé ! 💛",
"t.diary_saved": "Enregistré dans votre journal 💛",
"t.write_something": "Écrivez quelque chose à partager 💛",
"t.payment_cancel": "Paiement annulé.",
"t.payment_ok": "Paiement reçu ! Activation de votre abonnement… 💛",
"alb.title": "📸 Albums",
"alb.create": "＋ Créer un album",
"alb.new_title": "Titre de l'album",
"alb.new_ph": "Ex. : Mes souvenirs",
"alb.save": "Enregistrer", "alb.cancel": "Annuler",
"alb.empty": "Aucun album pour l'instant. Créez le premier ! 📸",
"alb.photos": "photos", "alb.add_photos": "＋ Ajouter des photos",
"alb.delete": "Supprimer", "alb.delete_album": "Supprimer l'album",
"alb.confirm_del_album": "Supprimer cet album et toutes ses photos ?",
"alb.confirm_del_photo": "Supprimer cette photo ?",
"alb.max_albums": "Maximum 6 albums par utilisateur",
"alb.max_photos": "Maximum 50 photos par album",
"alb.added": "Photo ajoutée ✅", "alb.created": "Album créé ✅",
"alb.deleted": "Supprimé ✅", "alb.view": "Voir l'album",
"alb.back": "← Albums", "alb.readonly": "Albums",
"t.member_active": "Abonnement actif ! 💛",
"flag.tip": "En cliquant, un avertissement sera envoyé à cet utilisateur pour qu'il cesse ce qu'il fait",
"flag.confirm": "Envoyer un avertissement à cet utilisateur ?",
"flag.sent": "Avertissement envoyé ⚠️",
"flag.self": "Vous ne pouvez pas vous signaler vous-même",
"flag.admin": "Vous ne pouvez pas signaler l'administrateur",
"flag.already": "Vous avez déjà envoyé un avertissement à cet utilisateur",
"flag.disabled_msg": "Votre compte est désactivé pour le chat en raison de multiples avertissements. 🚩",
}
};


/* ============================================================
   Traducción de la interfaz completa (24 dic 2026)
   Decisión de Georges: SOLO el idioma del dispositivo/navegador.
   Sin selector manual y sin elección guardada que lo contradiga:
   si el usuario cambia el idioma de su dispositivo, la app lo sigue.
   Los audios quedan en español (aviso «Audio en español» en la UI).
   El contenido del programa (casos, reflexiones, ejercicios, tests,
   preguntas de trivia y títulos virales) sigue en español; se traduce
   toda la interfaz que lo rodea.
   Filas: [español, english, français, português]
   ============================================================ */
const I18N_PHRASE_ROWS = [["La verdad incómoda", "The uncomfortable truth", "La vérité qui dérange", "A verdade incômoda"], ["Deja de perseguir. Acepta lo que es y recupera tu dignidad.", "Stop chasing. Accept what is and get your dignity back.", "Arrête de courir après. Accepte ce qui est et retrouve ta dignité.", "Pare de perseguir. Aceite o que é e recupere sua dignidade."], ["La desconexión", "Disconnection", "La déconnexion", "A desconexão"], ["El duelo duele estés dentro o fuera. Atrávesalo, no lo evites.", "Grief hurts whether you stay or leave. Go through it, don't avoid it.", "Le deuil fait mal, dedans ou dehors. Traverse-le, ne l'évite pas.", "O luto dói dentro ou fora. Atravesse-o, não o evite."], ["Reconoce la toxicidad", "Recognize toxicity", "Reconnais la toxicité", "Reconheça a toxicidade"], ["El abuso psicológico se disfraza de amor. Aprende a verlo.", "Psychological abuse disguises itself as love. Learn to see it.", "L'abus psychologique se déguise en amour. Apprends à le voir.", "O abuso psicológico se disfarça de amor. Aprenda a vê-lo."], ["Amor propio y límites", "Self-love and boundaries", "Amour de soi et limites", "Amor-próprio e limites"], ["Deja de limosnear amor. Pon cercas con puerta.", "Stop begging for love. Build fences with a gate.", "Arrête de mendier l'amour. Pose des clôtures avec une porte.", "Pare de mendigar amor. Coloque cercas com portão."], ["Rompe el patrón", "Break the pattern", "Brise le schéma", "Quebre o padrão"], ["Lo que no sanas, lo repites. Corta el ciclo.", "What you don't heal, you repeat. Break the cycle.", "Ce que tu ne guéris pas, tu le répètes. Brise le cycle.", "O que você não cura, você repete. Corte o ciclo."], ["Tu nuevo comienzo", "Your new beginning", "Ton nouveau départ", "Seu novo começo"], ["Diseña la vida amorosa que mereces.", "Design the love life you deserve.", "Conçois la vie amoureuse que tu mérites.", "Desenhe a vida amorosa que você merece."], ["📖 Cada día: un caso, una reflexión directa y un ejercicio por escrito para nombrar lo que sientes.", "📖 Every day: a case, a direct reflection and a written exercise to name what you feel.", "📖 Chaque jour : un cas, une réflexion directe et un exercice écrit pour nommer ce que tu ressens.", "📖 Todo dia: um caso, uma reflexão direta e um exercício escrito para nomear o que você sente."], ["✍️ Tu diario emocional y tu progreso guardados, para ver cuánto avanzas un día a la vez.", "✍️ Your emotional diary and progress saved, so you can see how far you come, one day at a time.", "✍️ Ton journal émotionnel et tes progrès sauvegardés, pour voir ton avancée un jour à la fois.", "✍️ Seu diário emocional e seu progresso salvos, para ver quanto você avança um dia de cada vez."], ["💬 Una comunidad de apoyo donde nadie camina este proceso en soledad.", "💬 A supportive community where no one walks this process alone.", "💬 Une communauté de soutien où personne ne traverse ce processus seul.", "💬 Uma comunidade de apoio onde ninguém caminha neste processo sozinho."], ["Un precio honesto", "An honest price", "Un prix honnête", "Um preço honesto"], ["Menos de lo que cuesta una salida. Más de lo que vale tu paz.", "Less than a night out. Worth more than your peace.", "Moins qu'une sortie. Plus que la valeur de ta paix.", "Menos do que custa um passeio. Mais do que vale a sua paz."], ["Mensual", "Monthly", "Mensuel", "Mensal"], ["/mes", "/month", "/mois", "/mês"], ["Programa completo de 30 días", "Full 30-day program", "Programme complet de 30 jours", "Programa completo de 30 dias"], ["Diario emocional ilimitado", "Unlimited emotional diary", "Journal émotionnel illimité", "Diário emocional ilimitado"], ["Seguimiento de progreso y rachas", "Progress and streak tracking", "Suivi des progrès et des séries", "Acompanhamento de progresso e sequências"], ["Cancela cuando quieras", "Cancel anytime", "Annule quand tu veux", "Cancele quando quiser"], ["Elegir mensual", "Choose monthly", "Choisir le mensuel", "Escolher mensal"], ["AHORRA 33%", "SAVE 33%", "ÉCONOMISE 33 %", "ECONOMIZE 33%"], ["Anual", "Yearly", "Annuel", "Anual"], ["/año", "/year", "/an", "/ano"], ["Todo lo del plan mensual", "Everything in the monthly plan", "Tout le plan mensuel", "Tudo do plano mensal"], ["2 meses gratis incluidos", "2 free months included", "2 mois gratuits inclus", "2 meses grátis incluídos"], ["Acceso a futuros programas", "Access to future programs", "Accès aux futurs programmes", "Acesso a programas futuros"], ["Elegir anual", "Choose yearly", "Choisir l'annuel", "Escolher anual"], ["7 días gratis", "7 free days", "7 jours gratuits", "7 dias grátis"], ["para probar el programa completo. Sin tarjeta, sin compromiso.", "to try the full program. No card, no commitment.", "pour essayer le programme complet. Sans carte, sans engagement.", "para testar o programa completo. Sem cartão, sem compromisso."], ["¿Necesito haber terminado mi relación para usar Reaviva tu Fe?", "Do I need to have ended my relationship to use Reaviva tu Fe?", "Dois-je avoir terminé ma relation pour utiliser Reaviva tu Fe ?", "Preciso ter terminado meu relacionamento para usar o Reaviva tu Fe?"], ["No. El programa sirve tanto para quien ya terminó y necesita soltar, como para quien sigue dentro de una relación que duele y necesita claridad.", "No. The program helps both people who already ended it and need to let go, and people still in a painful relationship who need clarity.", "Non. Le programme aide autant ceux qui ont déjà rompu et doivent lâcher prise que ceux qui sont encore dans une relation douloureuse et cherchent de la clarté.", "Não. O programa serve tanto para quem já terminou e precisa soltar, quanto para quem ainda está numa relação que dói e precisa de clareza."], ["¿Cuánto tiempo me toma cada día?", "How much time does each day take?", "Combien de temps chaque jour ?", "Quanto tempo leva cada dia?"], ["Entre 10 y 20 minutos: leer el caso y la reflexión, hacer el ejercicio por escrito y completar la acción del día.", "Between 10 and 20 minutes: read the case and reflection, do the written exercise and complete the day's action.", "Entre 10 et 20 minutes : lire le cas et la réflexion, faire l'exercice écrit et accomplir l'action du jour.", "Entre 10 e 20 minutos: ler o caso e a reflexão, fazer o exercício escrito e completar a ação do dia."], ["¿Qué pasa después de los 7 días gratis?", "What happens after the 7 free days?", "Que se passe-t-il après les 7 jours gratuits ?", "O que acontece depois dos 7 dias grátis?"], ["Puedes continuar con la membresía ($4.99/mes o $39.99/año) o quedarte con lo avanzado. Sin cargos sorpresa.", "You can continue with the membership ($4.99/month or $39.99/year) or keep what you've done. No surprise charges.", "Tu peux continuer avec l'abonnement (4,99 $/mois ou 39,99 $/an) ou garder ton avancée. Sans frais surprise.", "Você pode continuar com a assinatura ($4.99/mês ou $39.99/ano) ou ficar com o que avançou. Sem cobranças surpresa."], ["¿Esto reemplaza la terapia?", "Does this replace therapy?", "Cela remplace-t-il la thérapie ?", "Isso substitui a terapia?"], ["No. Reaviva tu Fe es un programa de acompañamiento y autoconocimiento, no un sustituto de ayuda psicológica profesional. Si estás en crisis, busca apoyo profesional.", "No. Reaviva tu Fe is a support and self-knowledge program, not a substitute for professional psychological help. If you are in crisis, seek professional support.", "Non. Reaviva tu Fe est un programme d'accompagnement et de connaissance de soi, pas un substitut à l'aide psychologique professionnelle. En crise, cherche un soutien professionnel.", "Não. O Reaviva tu Fe é um programa de acompanhamento e autoconhecimento, não substitui ajuda psicológica profissional. Se estiver em crise, busque apoio profissional."], ["¿Puedo cancelar cuando quiera?", "Can I cancel anytime?", "Puis-je annuler quand je veux ?", "Posso cancelar quando quiser?"], ["Sí, en un clic, sin preguntas ni penalidades. Tu progreso se conserva.", "Yes, in one click, no questions or penalties. Your progress is kept.", "Oui, en un clic, sans questions ni pénalités. Tes progrès sont conservés.", "Sim, em um clique, sem perguntas nem penalidades. Seu progresso é mantido."], ["Empezar gratis ahora", "Start free now", "Commencer gratuitement", "Começar grátis agora"], ["¿Olvidaste tu contraseña? 🔑", "Forgot your password? 🔑", "Mot de passe oublié ? 🔑", "Esqueceu sua senha? 🔑"], ["Sexo", "Gender", "Sexe", "Sexo"], ["País", "Country", "Pays", "País"], ["Selecciona", "Select", "Sélectionne", "Selecione"], ["Acepto los", "I accept the", "J'accepte les", "Aceito os"], ["Términos de Servicio", "Terms of Service", "Conditions d'utilisation", "Termos de Serviço"], ["y la", "and the", "et la", "e a"], ["Política de Privacidad", "Privacy Policy", "Politique de confidentialité", "Política de Privacidade"], [". Confirmo que tengo 18 años o más.", ". I confirm I am 18 or older.", ". Je confirme avoir 18 ans ou plus.", ". Confirmo que tenho 18 anos ou mais."], ["Quiero recibir correos de saludo en fechas especiales (opcional; puedes darte de baja cuando quieras).", "I want to receive greeting emails on special dates (optional; unsubscribe anytime).", "Je veux recevoir des e-mails de vœux aux dates spéciales (optionnel ; désinscription à tout moment).", "Quero receber e-mails de saudação em datas especiais (opcional; cancele quando quiser)."], ["Revisa tu correo", "Check your email", "Vérifie ton e-mail", "Verifique seu e-mail"], ["Te enviamos un link de confirmación a", "We sent a confirmation link to", "Nous avons envoyé un lien de confirmation à", "Enviamos um link de confirmação para"], ["tu correo", "your email", "ton e-mail", "seu e-mail"], ["Haz clic en el link para activar tu cuenta y poder entrar.", "Click the link to activate your account and sign in.", "Clique sur le lien pour activer ton compte et te connecter.", "Clique no link para ativar sua conta e entrar."], ["Reenviar correo", "Resend email", "Renvoyer l'e-mail", "Reenviar e-mail"], ["Volver al inicio", "Back to home", "Retour à l'accueil", "Voltar ao início"], ["Hola", "Hello", "Bonjour", "Olá"], ["📤 Compartir", "📤 Share", "📤 Partager", "📤 Compartilhar"], ["Salir", "Log out", "Se déconnecter", "Sair"], ["Mostrar contraseña", "Show password", "Afficher le mot de passe", "Mostrar senha"], ["Crea una contraseña fuerte (Mayús, minús, número y símbolo)", "Create a strong password (upper, lower, number and symbol)", "Crée un mot de passe fort (majuscule, minuscule, chiffre et symbole)", "Crie uma senha forte (maiúscula, minúscula, número e símbolo)"], ["Comparte Reaviva tu Fe con quien lo necesite", "Share Reaviva tu Fe with someone who needs it", "Partage Reaviva tu Fe avec qui en a besoin", "Compartilhe o Reaviva tu Fe com quem precisa"], ["Cerrar", "Close", "Fermer", "Fechar"], ["Guardar", "Save", "Enregistrer", "Salvar"], ["Cancelar", "Cancel", "Annuler", "Cancelar"], ["Enviar", "Send", "Envoyer", "Enviar"], ["Volver", "Back", "Retour", "Voltar"], ["Siguiente", "Next", "Suivant", "Seguinte"], ["Siguiente →", "Next →", "Suivant →", "Seguinte →"], ["Omitir", "Skip", "Passer", "Pular"], ["Cargando…", "Loading…", "Chargement…", "Carregando…"], ["Reintentar", "Retry", "Réessayer", "Tentar de novo"], ["Error", "Error", "Erreur", "Erro"], ["Idioma", "Language", "Langue", "Idioma"], ["🌍 Idioma", "🌍 Language", "🌍 Langue", "🌍 Idioma"], ["Audio en español", "Audio in Spanish", "Audio en espagnol", "Áudio em espanhol"], ["🎧 Escuchar", "🎧 Listen", "🎧 Écouter", "🎧 Ouvir"], ["🎙️ Reflexión de Relaciones", "🎙️ Relationship Reflection", "🎙️ Réflexion sur les relations", "🎙️ Reflexão de Relacionamentos"], ["Tu día de hoy", "Your day today", "Ta journée d'aujourd'hui", "Seu dia de hoje"], ["Un paso a la vez. Lo estás haciendo bien 💛", "One step at a time. You're doing well 💛", "Un pas à la fois. Tu t'en sors bien 💛", "Um passo de cada vez. Você está indo bem 💛"], ["Programa de 30 días", "30-day program", "Programme de 30 jours", "Programa de 30 dias"], ["Cada día se desbloquea a su tiempo. Sin prisa.", "Each day unlocks in its time. No rush.", "Chaque jour se débloque en son temps. Sans hâte.", "Cada dia é desbloqueado no seu tempo. Sem pressa."], ["Diario emocional", "Emotional diary", "Journal émotionnel", "Diário emocional"], ["¿Cómo estás hoy? Nómbrelo: lo que se nombra, se trabaja.", "How are you today? Name it: what gets named gets worked on.", "Comment vas-tu aujourd'hui ? Nomme-le : ce qui se nomme se travaille.", "Como você está hoje? Nomeie: o que se nomeia, se trabalha."], ["Mi ánimo hoy", "My mood today", "Mon humeur aujourd'hui", "Meu ânimo hoje"], ["Guardar en mi diario", "Save to my diary", "Enregistrer dans mon journal", "Salvar no meu diário"], ["Entradas anteriores", "Previous entries", "Entrées précédentes", "Entradas anteriores"], ["Escribe lo que sientes, sin filtro...", "Write what you feel, unfiltered...", "Écris ce que tu ressens, sans filtre...", "Escreva o que você sente, sem filtro..."], ["Tu progreso", "Your progress", "Tes progrès", "Seu progresso"], ["La constancia sana más que la prisa.", "Consistency heals more than hurry.", "La constance guérit plus que la hâte.", "A constância cura mais que a pressa."], ["💛 Recuerda", "💛 Remember", "💛 Souviens-toi", "💛 Lembre-se"], ["La estabilidad que buscabas en otra persona siempre estuvo dentro de ti.", "The stability you looked for in someone else was always inside you.", "La stabilité que tu cherchais chez quelqu'un d'autre a toujours été en toi.", "A estabilidade que você buscava em outra pessoa sempre esteve dentro de você."], ["Aprende jugando, un día a la vez.", "Learn by playing, one day at a time.", "Apprends en jouant, un jour à la fois.", "Aprenda jogando, um dia de cada vez."], ["días completados", "days completed", "jours terminés", "dias concluídos"], ["días de racha 🔥", "day streak 🔥", "jours de série 🔥", "dias de sequência 🔥"], ["de tu sanación", "of your healing", "de ta guérison", "da sua cura"], ["🌱 Fase 2 · Seguir sanando", "🌱 Phase 2 · Keep healing", "🌱 Phase 2 · Continuer à guérir", "🌱 Fase 2 · Continuar curando"], ["Completaste los 30 días. Tu proceso continúa en ciclos semanales con un tema por ciclo, sin fin.", "You completed the 30 days. Your process continues in weekly cycles, one theme per cycle, endlessly.", "Tu as terminé les 30 jours. Ton processus continue en cycles hebdomadaires, un thème par cycle, sans fin.", "Você concluiu os 30 dias. Seu processo continua em ciclos semanais, um tema por ciclo, sem fim."], ["Al completar los 30 días, tu proceso continúa aquí: ciclos semanales con un tema por ciclo, sin fin.", "When you complete the 30 days, your process continues here: weekly cycles, one theme per cycle, endlessly.", "Après les 30 jours, ton processus continue ici : cycles hebdomadaires, un thème par cycle, sans fin.", "Ao concluir os 30 dias, seu processo continua aqui: ciclos semanais, um tema por ciclo, sem fim."], ["Fase 2 · Ciclos semanales sin fin", "Phase 2 · Endless weekly cycles", "Phase 2 · Cycles hebdomadaires sans fin", "Fase 2 · Ciclos semanais sem fim"], ["Autoestima, límites, recaídas, rencor, confianza, propósito y más — solo con tu plan 💎", "Self-esteem, boundaries, relapses, resentment, trust, purpose and more — only with your plan 💎", "Estime de soi, limites, rechutes, rancune, confiance, but et plus — seulement avec ton abonnement 💎", "Autoestima, limites, recaídas, rancor, confiança, propósito e mais — só com seu plano 💎"], ["🔓 Desbloquea los 30 días", "🔓 Unlock the 30 days", "🔓 Débloque les 30 jours", "🔓 Desbloqueie os 30 dias"], ["Los primeros 7 días son gratis. Continúa tu proceso completo con la membresía.", "The first 7 days are free. Continue your full process with the membership.", "Les 7 premiers jours sont gratuits. Continue tout ton processus avec l'abonnement.", "Os primeiros 7 dias são grátis. Continue seu processo completo com a assinatura."], ["Ver planes", "See plans", "Voir les formules", "Ver planos"], ["Ver planes 💎", "See plans 💎", "Voir les formules 💎", "Ver planos 💎"], ["Ver planes 💳", "See plans 💳", "Voir les formules 💳", "Ver planos 💳"], ["📖 El caso", "📖 The case", "📖 Le cas", "📖 O caso"], ["💭 Reflexión", "💭 Reflection", "💭 Réflexion", "💭 Reflexão"], ["📝 Su historia", "📝 Your story", "📝 Ton histoire", "📝 Sua história"], ["✍️ Ejercicio", "✍️ Exercise", "✍️ Exercice", "✍️ Exercício"], ["✅ Acción de hoy", "✅ Today's action", "✅ Action du jour", "✅ Ação de hoje"], ["Escribe aquí tu historia… (mínimo 500 caracteres)", "Write your story here… (minimum 500 characters)", "Écris ton histoire ici… (minimum 500 caractères)", "Escreva aqui sua história… (mínimo 500 caracteres)"], ["Escribe aquí tu ejercicio… (mínimo 500 palabras para completar el día)", "Write your exercise here… (minimum 500 words to complete the day)", "Écris ton exercice ici… (minimum 500 mots pour terminer la journée)", "Escreva aqui seu exercício… (mínimo 500 palavras para concluir o dia)"], ["✓ Día completado", "✓ Day completed", "✓ Journée terminée", "✓ Dia concluído"], ["Marcar día como completado", "Mark day as completed", "Marquer la journée comme terminée", "Marcar dia como concluído"], ["← Anterior", "← Previous", "← Précédent", "← Anterior"], ["← Volver al programa", "← Back to the program", "← Retour au programme", "← Voltar ao programa"], ["Día no disponible", "Day not available", "Journée indisponible", "Dia indisponível"], ["Este día aún no está disponible 🌱", "This day isn't available yet 🌱", "Cette journée n'est pas encore disponible 🌱", "Este dia ainda não está disponível 🌱"], ["Completa el día", "Complete the day", "Termine la journée", "Complete o dia"], ["Completa este día primero para avanzar 🔒", "Complete this day first to move forward 🔒", "Termine d'abord cette journée pour avancer 🔒", "Complete este dia primeiro para avançar 🔒"], ["Cargando tu test… 🧠", "Loading your test… 🧠", "Chargement de ton test… 🧠", "Carregando seu teste… 🧠"], ["Test de progreso", "Progress test", "Test de progrès", "Teste de progresso"], ["🧠 ¿Cómo estás realmente?", "🧠 How are you really?", "🧠 Comment vas-tu vraiment ?", "🧠 Como você está realmente?"], ["Ver mi resultado 🧠", "See my result 🧠", "Voir mon résultat 🧠", "Ver meu resultado 🧠"], ["🎉 ¡Vas muy bien!", "🎉 You're doing great!", "🎉 Tu avances très bien !", "🎉 Você está indo muito bem!"], ["Puedes continuar al siguiente día.", "You can continue to the next day.", "Tu peux passer au jour suivant.", "Você pode continuar para o próximo dia."], ["Continuar →", "Continue →", "Continuer →", "Continuar →"], ["🤗 Tómate tu tiempo", "🤗 Take your time", "🤗 Prends ton temps", "🤗 Leve o seu tempo"], ["Tu corazón todavía está procesando mucho. Eso está bien — sanar no es una carrera.", "Your heart is still processing a lot. That's okay — healing is not a race.", "Ton cœur traite encore beaucoup de choses. C'est normal — guérir n'est pas une course.", "Seu coração ainda está processando muita coisa. Tudo bem — curar não é uma corrida."], ["Intentar de nuevo 🔄", "Try again 🔄", "Réessayer 🔄", "Tentar de novo 🔄"], ["Aún no tienes entradas. Escribe tu primera hoy 💛", "You have no entries yet. Write your first one today 💛", "Aucune entrée pour l'instant. Écris la première aujourd'hui 💛", "Você ainda não tem entradas. Escreva a primeira hoje 💛"], ["Elige un ánimo o escribe algo primero", "Pick a mood or write something first", "Choisis une humeur ou écris d'abord quelque chose", "Escolha um ânimo ou escreva algo primeiro"], ["Muy mal", "Very bad", "Très mal", "Muito mal"], ["Mal", "Bad", "Mal", "Mal"], ["Más o menos", "So-so", "Comme ci comme ça", "Mais ou menos"], ["Bien", "Good", "Bien", "Bem"], ["Muy bien", "Very good", "Très bien", "Muito bem"], ["días en total", "days in total", "jours au total", "dias no total"], ["racha 🔥", "streak 🔥", "série 🔥", "sequência 🔥"], ["completado", "completed", "terminé", "concluído"], ["Fase 2", "Phase 2", "Phase 2", "Fase 2"], ["Mi perfil", "My profile", "Mon profil", "Meu perfil"], ["Tu espacio, tu proceso 💛", "Your space, your process 💛", "Ton espace, ton processus 💛", "Seu espaço, seu processo 💛"], ["💰 Mis RV:", "💰 My RV:", "💰 Mes RV :", "💰 Meus RV:"], ["· Recargar 💳", "· Top up 💳", "· Recharger 💳", "· Recarregar 💳"], ["Mis RV — recargar", "My RV — top up", "Mes RV — recharger", "Meus RV — recarregar"], ["Inicia sesión para ver tu perfil.", "Sign in to see your profile.", "Connecte-toi pour voir ton profil.", "Entre para ver seu perfil."], ["Usuario", "User", "Utilisateur", "Usuário"], ["⭐ Plan Anual", "⭐ Yearly Plan", "⭐ Formule annuelle", "⭐ Plano Anual"], ["Plan Mensual", "Monthly Plan", "Formule mensuelle", "Plano Mensual"], ["Plan Anual", "Yearly Plan", "Formule annuelle", "Plano Anual"], ["Sin plan", "No plan", "Sans abonnement", "Sem plano"], ["📷 Agrega una portada", "📷 Add a cover", "📷 Ajoute une couverture", "📷 Adicione uma capa"], ["Cambiar portada", "Change cover", "Changer la couverture", "Mudar capa"], ["Cambiar foto", "Change photo", "Changer la photo", "Mudar foto"], ["📤 Compartir Reaviva tu Fe", "📤 Share Reaviva tu Fe", "📤 Partager Reaviva tu Fe", "📤 Compartilhar Reaviva tu Fe"], ["🤝 Afiliado · Gana 5 RV por referido", "🤝 Affiliate · Earn 5 RV per referral", "🤝 Affilié · Gagne 5 RV par parrainage", "🤝 Afiliado · Ganhe 5 RV por indicação"], ["¿Reaviva tu Fe te está ayudando? Compártelo con alguien que lo necesite 💛", "Is Reaviva tu Fe helping you? Share it with someone who needs it 💛", "Reaviva tu Fe t'aide-t-il ? Partage-le avec quelqu'un qui en a besoin 💛", "O Reaviva tu Fe está te ajudando? Compartilhe com alguém que precisa 💛"], ["🎬 Mención en video Redes Sociales", "🎬 Video mention on social media", "🎬 Mention en vidéo sur les réseaux sociaux", "🎬 Menção em vídeo nas redes sociais"], ["Pide que mencionemos un nombre en un video, con o sin imagen.", "Ask us to mention a name in a video, with or without an image.", "Demande que nous mentionnions un nom dans une vidéo, avec ou sans image.", "Peça que mencionemos um nome em um vídeo, com ou sem imagem."], ["📩 Sugerencias y problemas", "📩 Suggestions and problems", "📩 Suggestions et problèmes", "📩 Sugestões e problemas"], ["¿Algo no funciona o tienes una idea? Escríbenos aquí.", "Something not working or have an idea? Write to us here.", "Quelque chose ne marche pas ou tu as une idée ? Écris-nous ici.", "Algo não funciona ou você tem uma ideia? Escreva aqui."], ["Mi suscripción y mis datos", "My subscription and my data", "Mon abonnement et mes données", "Minha assinatura e meus dados"], ["Cargando tu suscripción…", "Loading your subscription…", "Chargement de ton abonnement…", "Carregando sua assinatura…"], ["⬇️ Exportar mis datos (JSON)", "⬇️ Export my data (JSON)", "⬇️ Exporter mes données (JSON)", "⬇️ Exportar meus dados (JSON)"], ["Te avisamos si llega un mensaje privado o hay actividad en la comunidad.", "We'll notify you if a private message arrives or there's community activity.", "Nous te préviendrons si un message privé arrive ou s'il y a de l'activité dans la communauté.", "Avisamos se chegar uma mensagem privada ou houver atividade na comunidade."], ["Quiero recibir correos de saludo en fechas especiales. Puedes desactivarlo cuando quieras.", "I want greeting emails on special dates. You can turn this off anytime.", "Je veux des e-mails de vœux aux dates spéciales. Tu peux désactiver à tout moment.", "Quero e-mails de saudação em datas especiais. Você pode desativar quando quiser."], ["Términos", "Terms", "Conditions", "Termos"], ["Privacidad", "Privacy", "Confidentialité", "Privacidade"], ["Contacto", "Contact", "Contact", "Contato"], ["🔑 Cambiar contraseña", "🔑 Change password", "🔑 Changer le mot de passe", "🔑 Mudar senha"], ["Contraseña actual", "Current password", "Mot de passe actuel", "Senha atual"], ["Nueva contraseña (mín. 6)", "New password (min. 6)", "Nouveau mot de passe (min. 6)", "Nova senha (mín. 6)"], ["Repite la nueva", "Repeat the new one", "Répète le nouveau", "Repita a nova"], ["No tienes una suscripción activa. Cuando actives un plan, aquí verás cómo gestionarlo o cancelarlo.", "You don't have an active subscription. When you activate a plan, you'll see here how to manage or cancel it.", "Tu n'as pas d'abonnement actif. Quand tu activeras une formule, tu verras ici comment la gérer ou l'annuler.", "Você não tem uma assinatura ativa. Quando ativar um plano, verá aqui como gerenciá-lo ou cancelá-lo."], ["Período actual hasta:", "Current period until:", "Période actuelle jusqu'au :", "Período atual até:"], ["· se renueva automáticamente", "· renews automatically", "· se renouvelle automatiquement", "· renova automaticamente"], ["activo ✅", "active ✅", "actif ✅", "ativo ✅"], ["Gestionar suscripción", "Manage subscription", "Gérer l'abonnement", "Gerenciar assinatura"], ["Cancelar suscripción", "Cancel subscription", "Annuler l'abonnement", "Cancelar assinatura"], ["¿Seguro que quieres cancelar? Tu acceso sigue hasta el final del período ya pagado y tu progreso se conserva. 💛", "Are you sure you want to cancel? Your access continues until the end of the paid period and your progress is kept. 💛", "Tu es sûr de vouloir annuler ? Ton accès continue jusqu'à la fin de la période payée et tes progrès sont conservés. 💛", "Tem certeza de que quer cancelar? Seu acesso continua até o fim do período pago e seu progresso é mantido. 💛"], ["Sí, cancelar mi suscripción", "Yes, cancel my subscription", "Oui, annuler mon abonnement", "Sim, cancelar minha assinatura"], ["No, quiero quedarme", "No, I want to stay", "Non, je veux rester", "Não, quero ficar"], ["No se pudo cargar tu suscripción. Inténtalo de nuevo en un momento.", "Couldn't load your subscription. Try again in a moment.", "Impossible de charger ton abonnement. Réessaie dans un instant.", "Não foi possível carregar sua assinatura. Tente de novo em instantes."], ["Abrir PayPal", "Open PayPal", "Ouvrir PayPal", "Abrir PayPal"], ["Motivo (opcional): cuéntanos por qué te vas", "Reason (optional): tell us why you're leaving", "Motif (optionnel) : dis-nous pourquoi tu pars", "Motivo (opcional): conte por que está saindo"], ["No se pudo cancelar. Inténtalo de nuevo.", "Couldn't cancel. Try again.", "Annulation impossible. Réessaie.", "Não foi possível cancelar. Tente de novo."], ["Suscripción cancelada 💛", "Subscription cancelled 💛", "Abonnement annulé 💛", "Assinatura cancelada 💛"], ["Tus datos se descargaron 💛", "Your data was downloaded 💛", "Tes données ont été téléchargées 💛", "Seus dados foram baixados 💛"], ["No se pudieron exportar tus datos. Inténtalo de nuevo.", "Couldn't export your data. Try again.", "Impossible d'exporter tes données. Réessaie.", "Não foi possível exportar seus dados. Tente de novo."], ["Correos de saludo activados 💛", "Greeting emails on 💛", "E-mails de vœux activés 💛", "E-mails de saudação ativados 💛"], ["Ya no recibirás correos de saludo.", "You won't receive greeting emails anymore.", "Tu ne recevras plus d'e-mails de vœux.", "Você não receberá mais e-mails de saudação."], ["No se pudo guardar. Inténtalo de nuevo.", "Couldn't save. Try again.", "Impossible d'enregistrer. Réessaie.", "Não foi possível salvar. Tente de novo."], ["🔗 Recomendado para ti", "🔗 Recommended for you", "🔗 Recommandé pour toi", "🔗 Recomendado para você"], ["✏️ Agrega una descripción", "✏️ Add a description", "✏️ Ajoute une description", "✏️ Adicione uma descrição"], ["✏️ Tu descripción", "✏️ Your description", "✏️ Ta description", "✏️ Sua descrição"], ["Cuéntanos algo sobre ti… (10 a 100 caracteres)", "Tell us something about you… (10 to 100 characters)", "Dis-nous quelque chose sur toi… (10 à 100 caractères)", "Conte algo sobre você… (10 a 100 caracteres)"], ["La descripción debe tener mínimo 10 caracteres ✏️", "The description must be at least 10 characters ✏️", "La description doit faire au moins 10 caractères ✏️", "A descrição deve ter no mínimo 10 caracteres ✏️"], ["Descripción actualizada ✏️", "Description updated ✏️", "Description mise à jour ✏️", "Descrição atualizada ✏️"], ["Foto de perfil actualizada 📷", "Profile photo updated 📷", "Photo de profil mise à jour 📷", "Foto de perfil atualizada 📷"], ["No se pudo leer el archivo", "Couldn't read the file", "Impossible de lire le fichier", "Não foi possível ler o arquivo"], ["No se pudo procesar la imagen", "Couldn't process the image", "Impossible de traiter l'image", "Não foi possível processar a imagem"], ["No se pudo leer la imagen", "Couldn't read the image", "Impossible de lire l'image", "Não foi possível ler a imagem"], ["Imagen sin dimensiones", "Image has no dimensions", "Image sans dimensions", "Imagem sem dimensões"], ["🖼️ Ajusta tu portada", "🖼️ Adjust your cover", "🖼️ Ajuste ta couverture", "🖼️ Ajuste sua capa"], ["Arrastra la imagen o usa los botones para centrarla", "Drag the image or use the buttons to center it", "Fais glisser l'image ou utilise les boutons pour la centrer", "Arraste a imagem ou use os botões para centralizá-la"], ["⬆️ Subir", "⬆️ Move up", "⬆️ Monter", "⬆️ Subir"], ["⬇️ Bajar", "⬇️ Move down", "⬇️ Descendre", "⬇️ Descer"], ["🎯 Centrar", "🎯 Center", "🎯 Centrer", "🎯 Centralizar"], ["✅ Publicar", "✅ Publish", "✅ Publier", "✅ Publicar"], ["Ya tienes el plan anual 🎉", "You already have the yearly plan 🎉", "Tu as déjà la formule annuelle 🎉", "Você já tem o plano anual 🎉"], ["Ya pagado este mes", "Already paid this month", "Déjà payé ce mois-ci", "Já pago este mês"], ["Total a pagar hoy", "Total to pay today", "Total à payer aujourd'hui", "Total a pagar hoje"], ["Actualizar mi plan →", "Upgrade my plan →", "Mettre à niveau ma formule →", "Atualizar meu plano →"], ["Serás redirigido a PayPal para confirmar. Después puedes cancelar tu plan mensual.", "You'll be redirected to PayPal to confirm. Afterwards you can cancel your monthly plan.", "Tu seras redirigé vers PayPal pour confirmer. Ensuite tu pourras annuler ta formule mensuelle.", "Você será redirecionado ao PayPal para confirmar. Depois poderá cancelar seu plano mensal."], ["No se pudo cargar la cotización. Intenta de nuevo.", "Couldn't load the quote. Try again.", "Impossible de charger le devis. Réessaie.", "Não foi possível carregar a cotação. Tente de novo."], ["Tu pago de renovación falló.", "Your renewal payment failed.", "Ton paiement de renouvellement a échoué.", "Seu pagamento de renovação falhou."], ["Renovar ahora", "Renew now", "Renouveler maintenant", "Renovar agora"], ["Tu plan está pausado", "Your plan is paused", "Ta formule est en pause", "Seu plano está pausado"], ["💛 Tu progreso, tu diario y tu saldo de RV están guardados.", "💛 Your progress, diary and RV balance are saved.", "💛 Tes progrès, ton journal et ton solde RV sont sauvegardés.", "💛 Seu progresso, seu diário e seu saldo de RV estão salvos."], ["Plan Mensual · $4.99/mes", "Monthly Plan · $4.99/month", "Formule mensuelle · 4,99 $/mois", "Plano Mensual · $4.99/mês"], ["⭐ Plan Anual · $39.99/año", "⭐ Yearly Plan · $39.99/year", "⭐ Formule annuelle · 39,99 $/an", "⭐ Plano Anual · $39.99/ano"], ["Ya renové mi pago", "I already renewed my payment", "J'ai déjà renouvelé mon paiement", "Já renovei meu pagamento"], ["Cerrar sesión", "Log out", "Se déconnecter", "Sair"], ["Recargar RV 💰", "Top up RV 💰", "Recharger RV 💰", "Recarregar RV 💰"], ["💰 Recargar RV", "💰 Top up RV", "💰 Recharger RV", "💰 Recarregar RV"], ["Cargando paquetes…", "Loading packs…", "Chargement des packs…", "Carregando pacotes…"], ["Comprar 💳", "Buy 💳", "Acheter 💳", "Comprar 💳"], ["Error cargando paquetes.", "Error loading packs.", "Erreur de chargement des packs.", "Erro ao carregar pacotes."], ["Conectando con PayPal…", "Connecting to PayPal…", "Connexion à PayPal…", "Conectando ao PayPal…"], ["No se pudo crear la orden", "Couldn't create the order", "Impossible de créer la commande", "Não foi possível criar o pedido"], ["PayPal no devolvió link de pago", "PayPal didn't return a payment link", "PayPal n'a pas renvoyé de lien de paiement", "O PayPal não devolveu link de pagamento"], ["No se encontró la orden de PayPal.", "PayPal order not found.", "Commande PayPal introuvable.", "Pedido do PayPal não encontrado."], ["Confirmando tu pago… 💰", "Confirming your payment… 💰", "Confirmation de ton paiement… 💰", "Confirmando seu pagamento… 💰"], ["No se pudo confirmar el pago", "Couldn't confirm the payment", "Impossible de confirmer le paiement", "Não foi possível confirmar o pagamento"], ["Estos RV ya estaban en tu cuenta 💰", "These RV were already in your account 💰", "Ces RV étaient déjà sur ton compte 💰", "Esses RV já estavam na sua conta 💰"], ["Primero crea tu cuenta gratis 💛", "First create your free account 💛", "Crée d'abord ton compte gratuit 💛", "Primeiro crie sua conta grátis 💛"], ["No se pudo iniciar el pago.", "Couldn't start the payment.", "Impossible de lancer le paiement.", "Não foi possível iniciar o pagamento."], ["Pagos no configurados todavía", "Payments not set up yet", "Paiements pas encore configurés", "Pagamentos ainda não configurados"], ["Pagos próximamente — te avisaremos 💛", "Payments coming soon — we'll let you know 💛", "Paiements bientôt — on te préviendra 💛", "Pagamentos em breve — avisaremos 💛"], ["No se pudo iniciar el pago. Inténtalo de nuevo.", "Couldn't start the payment. Try again.", "Impossible de lancer le paiement. Réessaie.", "Não foi possível iniciar o pagamento. Tente de novo."], ["Actualiza tu plan 💎", "Upgrade your plan 💎", "Améliore ta formule 💎", "Atualize seu plano 💎"], ["Actualiza tu plan 💎 para seguir participando", "Upgrade your plan 💎 to keep taking part", "Améliore ta formule 💎 pour continuer à participer", "Atualize seu plano 💎 para continuar participando"], ["Actualiza tu método de pago 💎 para seguir participando", "Update your payment method 💎 to keep taking part", "Mets à jour ton moyen de paiement 💎 pour continuer à participer", "Atualize seu método de pagamento 💎 para continuar participando"], ["💬 Mensajes privados", "💬 Private messages", "💬 Messages privés", "💬 Mensagens privadas"], ["Conversaciones 1 a 1. Los mensajes se eliminan en 48 horas ⏳", "1-to-1 conversations. Messages are deleted in 48 hours ⏳", "Conversations en tête-à-tête. Les messages sont supprimés en 48 heures ⏳", "Conversas 1 a 1. As mensagens são apagadas em 48 horas ⏳"], ["Ver quién está en línea", "See who's online", "Voir qui est en ligne", "Ver quem está online"], ["Ver publicaciones que oculté", "See posts I hid", "Voir les publications que j'ai masquées", "Ver publicações que ocultei"], ["Activar/silenciar sonido", "Turn sound on/off", "Activer/couper le son", "Ativar/silenciar som"], ["Agregar un link (con plan: 2 RV · sin plan: 3 RV)", "Add a link (with plan: 2 RV · without plan: 3 RV)", "Ajouter un lien (avec formule : 2 RV · sans : 3 RV)", "Adicionar um link (com plano: 2 RV · sem plano: 3 RV)"], ["No hay nadie en línea ahora mismo.", "Nobody is online right now.", "Personne n'est en ligne pour le moment.", "Não há ninguém online agora."], ["¡Vuelve en un rato! 💛", "Come back in a bit! 💛", "Reviens dans un moment ! 💛", "Volte daqui a pouco! 💛"], ["No se pudo cargar la lista", "Couldn't load the list", "Impossible de charger la liste", "Não foi possível carregar a lista"], ["Nadie en línea ahora mismo", "Nobody online right now", "Personne en ligne pour le moment", "Ninguém online agora"], ["🔴 Nadie en línea", "🔴 Nobody online", "🔴 Personne en ligne", "🔴 Ninguém online"], ["🟢 En línea", "🟢 Online", "🟢 En ligne", "🟢 Online"], ["En línea", "Online", "En ligne", "Online"], ["Ver perfil", "View profile", "Voir le profil", "Ver perfil"], ["Ver perfil 👤", "View profile 👤", "Voir le profil 👤", "Ver perfil 👤"], ["👑 El administrador se ha conectado", "👑 The administrator is online", "👑 L'administrateur est connecté", "👑 O administrador entrou"], ["Cargando comentarios…", "Loading comments…", "Chargement des commentaires…", "Carregando comentários…"], ["Sé la primera persona en compartir", "Be the first to share", "Sois la première personne à partager", "Seja a primeira pessoa a compartilhar"], ["Tu historia puede ayudar a alguien que lo necesita.", "Your story can help someone who needs it.", "Ton histoire peut aider quelqu'un qui en a besoin.", "Sua história pode ajudar alguém que precisa."], ["Error cargando la comunidad", "Error loading the community", "Erreur de chargement de la communauté", "Erro ao carregar a comunidade"], ["No tienes publicaciones ocultas.", "You have no hidden posts.", "Tu n'as aucune publication masquée.", "Você não tem publicações ocultas."], ["Los temas son para miembros con plan 💎", "Topics are for members with a plan 💎", "Les sujets sont pour les membres avec formule 💎", "Os temas são para membros com plano 💎"], ["No se pudieron cargar los temas", "Couldn't load topics", "Impossible de charger les sujets", "Não foi possível carregar os temas"], ["No hay temas activos. ¡Crea el primero! 🎉", "No active topics. Create the first one! 🎉", "Aucun sujet actif. Crée le premier ! 🎉", "Não há temas ativos. Crie o primeiro! 🎉"], ["📷 Foto eliminada", "📷 Photo deleted", "📷 Photo supprimée", "📷 Foto apagada"], ["Cargando perfil…", "Loading profile…", "Chargement du profil…", "Carregando perfil…"], ["Perfiles solo para miembros con plan", "Profiles only for members with a plan", "Profils réservés aux membres avec formule", "Perfis só para membros com plano"], ["📷 Álbumes", "📷 Albums", "📷 Albums", "📷 Álbuns"], ["Este usuario aún no tiene álbumes.", "This user has no albums yet.", "Cet utilisateur n'a pas encore d'albums.", "Este usuário ainda não tem álbuns."], ["💬 Mensaje privado", "💬 Private message", "💬 Message privé", "💬 Mensagem privada"], ["No se pudo cargar el perfil.", "Couldn't load the profile.", "Impossible de charger le profil.", "Não foi possível carregar o perfil."], ["← Volver al perfil", "← Back to profile", "← Retour au profil", "← Voltar ao perfil"], ["Álbum vacío.", "Empty album.", "Album vide.", "Álbum vazio."], ["0 seleccionados", "0 selected", "0 sélectionnés", "0 selecionados"], ["🗑️ Eliminar", "🗑️ Delete", "🗑️ Supprimer", "🗑️ Excluir"], ["😊 Emojis", "😊 Emojis", "😊 Émojis", "😊 Emojis"], ["☑️ Seleccionar mensajes", "☑️ Select messages", "☑️ Sélectionner des messages", "☑️ Selecionar mensagens"], ["Toca los mensajes que quieres eliminar ☑️", "Tap the messages you want to delete ☑️", "Touche les messages à supprimer ☑️", "Toque nas mensagens que quer excluir ☑️"], ["💎 Solo los miembros con plan pueden empezar un chat.", "💎 Only members with a plan can start a chat.", "💎 Seuls les membres avec formule peuvent démarrer un chat.", "💎 Só membros com plano podem começar um chat."], ["Si alguien con plan te escribe, aquí podrás responder con emojis 😊", "If someone with a plan writes to you, you can reply here with emojis 😊", "Si quelqu'un avec une formule t'écrit, tu pourras répondre ici avec des émojis 😊", "Se alguém com plano te escrever, aqui você poderá responder com emojis 😊"], ["Enviar fotos es para miembros con plan 💎", "Sending photos is for members with a plan 💎", "Envoyer des photos est réservé aux membres avec formule 💎", "Enviar fotos é para membros com plano 💎"], ["Más chats", "More chats", "Plus de chats", "Mais chats"], ["Sin plan solo puedes enviar emojis 😊 Con un plan puedes escribir y enviar de todo 💎", "Without a plan you can only send emojis 😊 With a plan you can write and send everything 💎", "Sans formule, tu peux seulement envoyer des émojis 😊 Avec une formule, tu peux tout écrire et envoyer 💎", "Sem plano você só pode enviar emojis 😊 Com um plano pode escrever e enviar de tudo 💎"], ["Actualiza a un plan anual para enviar mensajes privados 💎", "Upgrade to a yearly plan to send private messages 💎", "Passe à la formule annuelle pour envoyer des messages privés 💎", "Atualize para um plano anual para enviar mensagens privadas 💎"], ["🚩 Solo puedes ver los mensajes (chat deshabilitado)", "🚩 You can only view messages (chat disabled)", "🚩 Tu peux seulement voir les messages (chat désactivé)", "🚩 Você só pode ver as mensagens (chat desativado)"], ["🚩 Tu capacidad de escribir está deshabilitada. Solo puedes ver los mensajes.", "🚩 Your ability to write is disabled. You can only view messages.", "🚩 Ta capacité d'écrire est désactivée. Tu peux seulement voir les messages.", "🚩 Sua capacidade de escrever está desativada. Você só pode ver as mensagens."], ["💳 Actualiza tu pago para seguir participando — solo puedes ver los mensajes", "💳 Update your payment to keep taking part — you can only view messages", "💳 Mets à jour ton paiement pour continuer à participer — tu peux seulement voir les messages", "💳 Atualize seu pagamento para continuar participando — você só pode ver as mensagens"], ["⏰ Tu prueba gratuita terminó — solo puedes ver los mensajes", "⏰ Your free trial ended — you can only view messages", "⏰ Ton essai gratuit est terminé — tu peux seulement voir les messages", "⏰ Seu teste grátis terminou — você só pode ver as mensagens"], ["💳 Tu pago no pudo procesarse. Actualiza tu método de pago para seguir participando (tócalo aquí)", "💳 Your payment couldn't be processed. Update your payment method to keep taking part (tap here)", "💳 Ton paiement n'a pas pu être traité. Mets à jour ton moyen de paiement pour continuer (touche ici)", "💳 Seu pagamento não pôde ser processado. Atualize seu método de pagamento para continuar (toque aqui)"], ["⏰ Tu prueba gratuita terminó. Actualiza a un plan pago para seguir participando 💎 (tócalo aquí)", "⏰ Your free trial ended. Upgrade to a paid plan to keep taking part 💎 (tap here)", "⏰ Ton essai gratuit est terminé. Passe à une formule payante pour continuer 💎 (touche ici)", "⏰ Seu teste grátis terminou. Atualize para um plano pago para continuar 💎 (toque aqui)"], ["Pega tu link (https://…):", "Paste your link (https://…):", "Colle ton lien (https://…) :", "Cole seu link (https://…):"], ["Link inválido 🚫", "Invalid link 🚫", "Lien invalide 🚫", "Link inválido 🚫"], ["Publicar un link cuesta 3 RV 💰 — consíguelos refiriendo amigos 🤝", "Posting a link costs 3 RV 💰 — earn them by referring friends 🤝", "Publier un lien coûte 3 RV 💰 — gagne-les en parrainant des amis 🤝", "Publicar um link custa 3 RV 💰 — consiga indicando amigos 🤝"], ["Escribe un mensaje un poco más completo (mínimo 10 caracteres).", "Write a slightly fuller message (minimum 10 characters).", "Écris un message un peu plus complet (minimum 10 caractères).", "Escreva uma mensagem um pouco mais completa (mínimo 10 caracteres)."], ["No se pudo registrar tu reacción.", "Couldn't save your reaction.", "Impossible d'enregistrer ta réaction.", "Não foi possível registrar sua reação."], ["Publicación oculta 👁️", "Post hidden 👁️", "Publication masquée 👁️", "Publicação ocultada 👁️"], ["Publicación visible de nuevo 👁️", "Post visible again 👁️", "Publication visible à nouveau 👁️", "Publicação visível de novo 👁️"], ["Volver a mostrar", "Show again", "Afficher à nouveau", "Mostrar de novo"], ["¡Publicado con RV! 📢 Gracias por compartir 💛", "Posted with RV! 📢 Thanks for sharing 💛", "Publié avec RV ! 📢 Merci de partager 💛", "Publicado com RV! 📢 Obrigado por compartilhar 💛"], ["¡Publicado! Gracias por compartir 💛", "Posted! Thanks for sharing 💛", "Publié ! Merci de partager 💛", "Publicado! Obrigado por compartilhar 💛"], ["Escribe un nombre para el tema.", "Write a name for the topic.", "Écris un nom pour le sujet.", "Escreva um nome para o tema."], ["Elige una imagen válida.", "Choose a valid image.", "Choisis une image valide.", "Escolha uma imagem válida."], ["No se pudo leer esa imagen. Si es HEIC (de iPhone), conviértela a JPG o PNG. 🙏", "Couldn't read that image. If it's HEIC (from iPhone), convert it to JPG or PNG. 🙏", "Impossible de lire cette image. Si c'est du HEIC (iPhone), convertis-la en JPG ou PNG. 🙏", "Não foi possível ler essa imagem. Se for HEIC (do iPhone), converta para JPG ou PNG. 🙏"], ["Abrir álbum", "Open album", "Ouvrir l'album", "Abrir álbum"], ["Más opciones", "More options", "Plus d'options", "Mais opções"], ["🔔 Avisos activados: te avisaremos de mensajes nuevos.", "🔔 Notifications on: we'll alert you to new messages.", "🔔 Notifications activées : nous te préviendrons des nouveaux messages.", "🔔 Avisos ativados: avisaremos sobre mensagens novas."], ["Sin permiso no podemos avisarte fuera de la app. Las insignias siguen funcionando.", "Without permission we can't notify you outside the app. Badges still work.", "Sans permission, nous ne pouvons pas te prévenir hors de l'app. Les badges fonctionnent toujours.", "Sem permissão não podemos avisar fora do app. Os selos continuam funcionando."], ["No se pudo activar el aviso del navegador.", "Couldn't enable browser notifications.", "Impossible d'activer les notifications du navigateur.", "Não foi possível ativar o aviso do navegador."], ["🔔 Avisos de mensajes activados", "🔔 Message notifications on", "🔔 Notifications de messages activées", "🔔 Avisos de mensagens ativados"], ["🔕 Avisos bloqueados en el navegador", "🔕 Notifications blocked in the browser", "🔕 Notifications bloquées dans le navigateur", "🔕 Avisos bloqueados no navegador"], ["🔔 Activar avisos de mensajes nuevos", "🔔 Turn on new-message notifications", "🔔 Activer les notifications de nouveaux messages", "🔔 Ativar avisos de mensagens novas"], ["✉️ Tienes un mensaje privado nuevo", "✉️ You have a new private message", "✉️ Tu as un nouveau message privé", "✉️ Você tem uma mensagem privada nova"], ["💬 Hay actividad nueva en la comunidad", "💬 There's new activity in the community", "💬 Nouvelle activité dans la communauté", "💬 Há atividade nova na comunidade"], ["¿Sigues ahí?", "Still there?", "Tu es toujours là ?", "Você ainda está aí?"], ["Mueve el mouse o presiona cualquier tecla para seguir.", "Move the mouse or press any key to continue.", "Bouge la souris ou appuie sur une touche pour continuer.", "Mova o mouse ou pressione qualquer tecla para continuar."], ["Seguir aquí 💛", "Stay here 💛", "Rester ici 💛", "Continuar aqui 💛"], ["Sesión cerrada por inactividad ⏱️", "Session closed due to inactivity ⏱️", "Session fermée pour inactivité ⏱️", "Sessão encerrada por inatividade ⏱️"], ["Cuéntanos tu sugerencia o el problema que encontraste. Lo lee directamente el equipo de Reaviva tu Fe.", "Tell us your suggestion or the problem you found. The Reaviva tu Fe team reads it directly.", "Dis-nous ta suggestion ou le problème rencontré. L'équipe Reaviva tu Fe le lit directement.", "Conte sua sugestão ou o problema que encontrou. A equipe do Reaviva tu Fe lê diretamente."], ["💡 Tengo una sugerencia", "💡 I have a suggestion", "💡 J'ai une suggestion", "💡 Tenho uma sugestão"], ["⚠️ Tengo un problema", "⚠️ I have a problem", "⚠️ J'ai un problème", "⚠️ Tenho um problema"], ["❓ Otra consulta", "❓ Another question", "❓ Autre question", "❓ Outra consulta"], ["Enviar 📩", "Send 📩", "Envoyer 📩", "Enviar 📩"], ["✅ ¡Gracias! Tu mensaje fue enviado.", "✅ Thank you! Your message was sent.", "✅ Merci ! Ton message a été envoyé.", "✅ Obrigado! Sua mensagem foi enviada."], ["No se pudo abrir la ventana. Recarga la página e intenta de nuevo.", "Couldn't open the window. Reload the page and try again.", "Impossible d'ouvrir la fenêtre. Recharge la page et réessaie.", "Não foi possível abrir a janela. Recarregue a página e tente de novo."], ["Pide que mencionemos un nombre en un video de nuestras redes sociales. Elige una opción. Los RV", "Ask us to mention a name in a video on our social media. Choose an option. RV", "Demande que nous mentionnions un nom dans une vidéo de nos réseaux sociaux. Choisis une option. Les RV", "Peça que mencionemos um nome em um vídeo das nossas redes sociais. Escolha uma opção. Os RV"], ["no son reembolsables", "are non-refundable", "ne sont pas remboursables", "não são reembolsáveis"], ["· Solo el nombre", "· Name only", "· Le nom seulement", "· Só o nome"], ["Nombre de hombre o mujer, sin imagen", "A man's or woman's name, no image", "Nom d'homme ou de femme, sans image", "Nome de homem ou mulher, sem imagem"], ["· Nombre + imagen", "· Name + image", "· Nom + image", "· Nome + imagem"], ["El nombre y una imagen en el video", "The name and an image in the video", "Le nom et une image dans la vidéo", "O nome e uma imagem no vídeo"], ["👨 Hombre", "👨 Man", "👨 Homme", "👨 Homem"], ["👩 Mujer", "👩 Woman", "👩 Femme", "👩 Mulher"], ["⚠️ Escribe el primer nombre y apellido solamente.", "⚠️ Write the first name and last name only.", "⚠️ Écris seulement le prénom et le nom.", "⚠️ Escreva apenas o primeiro nome e o sobrenome."], ["📷 Elegir imágenes (JPG o PNG, máx 5 · 1.5MB c/u)", "📷 Choose images (JPG or PNG, max 5 · 1.5MB each)", "📷 Choisir des images (JPG ou PNG, max 5 · 1,5 Mo chacune)", "📷 Escolher imagens (JPG ou PNG, máx. 5 · 1.5MB cada)"], ["no tienen devolución", "are non-refundable", "ne sont pas remboursables", "não têm devolução"], ["Enviar solicitud 🎬", "Send request 🎬", "Envoyer la demande 🎬", "Enviar solicitação 🎬"], ["Mis solicitudes", "My requests", "Mes demandes", "Minhas solicitações"], ["Aún no has pedido ninguna mención.", "You haven't requested any mention yet.", "Tu n'as encore demandé aucune mention.", "Você ainda não pediu nenhuma menção."], ["No se pudieron cargar tus solicitudes.", "Couldn't load your requests.", "Impossible de charger tes demandes.", "Não foi possível carregar suas solicitações."], ["RV (sin devolución)", "RV (non-refundable)", "RV (non remboursables)", "RV (sem devolução)"], ["Puedes enviar hasta 5 imágenes en total.", "You can send up to 5 images in total.", "Tu peux envoyer jusqu'à 5 images au total.", "Você pode enviar até 5 imagens no total."], ["Todas las imágenes deben ser JPG o PNG.", "All images must be JPG or PNG.", "Toutes les images doivent être JPG ou PNG.", "Todas as imagens devem ser JPG ou PNG."], ["Cada imagen debe pesar máximo 1.5MB.", "Each image must be at most 1.5MB.", "Chaque image doit faire au maximum 1,5 Mo.", "Cada imagem deve pesar no máximo 1.5MB."], ["No se pudo leer una imagen.", "Couldn't read an image.", "Impossible de lire une image.", "Não foi possível ler uma imagem."], ["Tu saldo:", "Your balance:", "Ton solde :", "Seu saldo:"], ["Escribe el nombre del hombre (2 a 60 caracteres).", "Write the man's name (2 to 60 characters).", "Écris le nom de l'homme (2 à 60 caractères).", "Escreva o nome do homem (2 a 60 caracteres)."], ["Escribe el nombre de la mujer (2 a 60 caracteres).", "Write the woman's name (2 to 60 characters).", "Écris le nom de la femme (2 à 60 caractères).", "Escreva o nome da mulher (2 a 60 caracteres)."], ["Elige al menos una imagen JPG o PNG, o elige la opción de 3 RV.", "Choose at least one JPG or PNG image, or pick the 3 RV option.", "Choisis au moins une image JPG ou PNG, ou l'option 3 RV.", "Escolha pelo menos uma imagem JPG ou PNG, ou a opção de 3 RV."], ["Debes aceptar las condiciones para enviar tu solicitud.", "You must accept the conditions to send your request.", "Tu dois accepter les conditions pour envoyer ta demande.", "Você deve aceitar as condições para enviar sua solicitação."], ["Programa de Afiliados", "Affiliate Program", "Programme d'affiliation", "Programa de Afiliados"], ["Comparte tu link: por cada persona que se registre con él,", "Share your link: for every person who registers with it,", "Partage ton lien : pour chaque personne qui s'inscrit avec,", "Compartilhe seu link: por cada pessoa que se registrar com ele,"], ["ganas 5 RV", "you earn 5 RV", "tu gagnes 5 RV", "você ganha 5 RV"], ["referidos", "referrals", "parrainages", "indicados"], ["RV ganados", "RV earned", "RV gagnés", "RV ganhos"], ["Tu link de afiliado:", "Your affiliate link:", "Ton lien d'affilié :", "Seu link de afiliado:"], ["Mensaje listo para compartir:", "Ready-to-share message:", "Message prêt à partager :", "Mensagem pronta para compartilhar:"], ["💔 ¿Terminaste una relación y no sabes cómo seguir?", "💔 Did a relationship end and you don't know how to go on?", "💔 Une relation s'est terminée et tu ne sais pas comment continuer ?", "💔 Terminou um relacionamento e não sabe como seguir?"], ["✅ 7 días GRATIS · Sin tarjeta", "✅ 7 days FREE · No card", "✅ 7 jours GRATUITS · Sans carte", "✅ 7 dias GRÁTIS · Sem cartão"], ["📋 Copiar mensaje", "📋 Copy message", "📋 Copier le message", "📋 Copiar mensagem"], ["Con RV puedes publicar links y fotos en el chat 📎🔗", "With RV you can post links and photos in the chat 📎🔗", "Avec des RV, tu peux publier des liens et des photos dans le chat 📎🔗", "Com RV você pode publicar links e fotos no chat 📎🔗"], ["📤 Comparte Reaviva tu Fe", "📤 Share Reaviva tu Fe", "📤 Partage Reaviva tu Fe", "📤 Compartilhe o Reaviva tu Fe"], ["Copiar link", "Copy link", "Copier le lien", "Copiar link"], ["✅ ¡Link copiado! Pégalo donde quieras 💛", "✅ Link copied! Paste it anywhere 💛", "✅ Lien copié ! Colle-le où tu veux 💛", "✅ Link copiado! Cole onde quiser 💛"], ["Copia el link manualmente:", "Copy the link manually:", "Copie le lien manuellement :", "Copie o link manualmente:"], ["Mensaje copiado 📋", "Message copied 📋", "Message copié 📋", "Mensagem copiada 📋"], ["💬 Crear un tema", "💬 Create a topic", "💬 Créer un sujet", "💬 Criar um tema"], ["El tema durará 2 horas. Tu mensaje se publicará como", "The topic will last 2 hours. Your message will be posted as", "Le sujet durera 2 heures. Ton message sera publié comme", "O tema durará 2 horas. Sua mensagem será publicada como"], ["Crear tema 🎉", "Create topic 🎉", "Créer le sujet 🎉", "Criar tema 🎉"], ["💰 Recargar RV", "💰 Top up RV", "💰 Recharger RV", "💰 Recarregar RV"], ["Los RV te permiten compartir enlaces, redes sociales y publicidad en el chat.", "RV let you share links, social media and ads in the chat.", "Les RV te permettent de partager des liens, des réseaux sociaux et de la publicité dans le chat.", "Os RV permitem compartilhar links, redes sociais e publicidade no chat."], ["10 RV = 5 links", "10 RV = 5 links", "10 RV = 5 liens", "10 RV = 5 links"], ["10 RV = 8 imágenes", "10 RV = 8 images", "10 RV = 8 images", "10 RV = 8 imagens"], ["Los RV nunca vencen.", "RV never expire.", "Les RV n'expirent jamais.", "Os RV nunca vencem."], ["¿Olvidaste tu contraseña? Recupérala aquí 🔑", "Forgot your password? Recover it here 🔑", "Mot de passe oublié ? Récupère-le ici 🔑", "Esqueceu sua senha? Recupere aqui 🔑"], ["🔑 Recuperar acceso", "🔑 Recover access", "🔑 Récupérer l'accès", "🔑 Recuperar acesso"], ["Te enviaremos un código de", "We'll send you a code of", "Nous t'enverrons un code de", "Enviaremos um código de"], ["10 segundos", "10 seconds", "10 secondes", "10 segundos"], ["a tu correo.", "to your email.", "à ton e-mail.", "para seu e-mail."], ["Enviar código", "Send code", "Envoyer le code", "Enviar código"], ["ahora mismo", "right now", "tout de suite", "agora mesmo"], ["⏳ El código vence en 10 segundos.", "⏳ The code expires in 10 seconds.", "⏳ Le code expire dans 10 secondes.", "⏳ O código vence em 10 segundos."], ["Entrar con código", "Sign in with code", "Se connecter avec le code", "Entrar com código"], ["Cambia tu contraseña", "Change your password", "Change ton mot de passe", "Mude sua senha"], ["Por seguridad, crea una contraseña nueva para seguir usando Reaviva tu Fe.", "For security, create a new password to keep using Reaviva tu Fe.", "Par sécurité, crée un nouveau mot de passe pour continuer avec Reaviva tu Fe.", "Por segurança, crie uma nova senha para continuar usando o Reaviva tu Fe."], ["Guardar nueva contraseña", "Save new password", "Enregistrer le nouveau mot de passe", "Salvar nova senha"], ["revisa tu correo", "check your email", "vérifie ton e-mail", "verifique seu e-mail"], ["Escribe tu correo en la pantalla de Entrar e inténtalo de nuevo.", "Enter your email on the Sign-in screen and try again.", "Écris ton e-mail sur l'écran de connexion et réessaie.", "Escreva seu e-mail na tela de Entrar e tente de novo."], ["Sin conexión con el servidor.", "No connection to the server.", "Pas de connexion au serveur.", "Sem conexão com o servidor."], ["Sin conexión con el servidor", "No connection to the server", "Pas de connexion au serveur", "Sem conexão com o servidor"], ["Sin conexión con el servidor. Revisa tu internet.", "No connection to the server. Check your internet.", "Pas de connexion au serveur. Vérifie ton internet.", "Sem conexão com o servidor. Verifique sua internet."], ["Sin conexión.", "No connection.", "Pas de connexion.", "Sem conexão."], ["La contraseña debe tener al menos 6 caracteres.", "The password must be at least 6 characters.", "Le mot de passe doit faire au moins 6 caractères.", "A senha deve ter pelo menos 6 caracteres."], ["No se pudo entrar. Inténtalo de nuevo.", "Couldn't sign in. Try again.", "Connexion impossible. Réessaie.", "Não foi possível entrar. Tente de novo."], ["¿Olvidaste tu contraseña?", "Forgot your password?", "Mot de passe oublié ?", "Esqueceu sua senha?"], ["Olvidé mi contraseña", "I forgot my password", "J'ai oublié mon mot de passe", "Esqueci minha senha"], ["solo cambiar contraseña", "just change password", "changer seulement le mot de passe", "só mudar a senha"], ["Código de 6 dígitos", "6-digit code", "Code à 6 chiffres", "Código de 6 dígitos"], ["Escribe el código de 6 dígitos.", "Enter the 6-digit code.", "Écris le code à 6 chiffres.", "Escreva o código de 6 dígitos."], ["Código inválido.", "Invalid code.", "Code invalide.", "Código inválido."], ["Nueva contraseña (mín. 6 caracteres)", "New password (min. 6 characters)", "Nouveau mot de passe (min. 6 caractères)", "Nova senha (mín. 6 caracteres)"], ["Repite la nueva contraseña", "Repeat the new password", "Répète le nouveau mot de passe", "Repita a nova senha"], ["Las contraseñas no coinciden.", "Passwords don't match.", "Les mots de passe ne correspondent pas.", "As senhas não coincidem."], ["Contraseña actualizada ✅", "Password updated ✅", "Mot de passe mis à jour ✅", "Senha atualizada ✅"], ["La contraseña debe tener mínimo 8 caracteres, 1 mayúscula, 1 minúscula, 1 número y 1 carácter especial (ej: ReavivaTuFe#2026)", "The password must have at least 8 characters, 1 uppercase, 1 lowercase, 1 number and 1 special character (e.g. ReavivaTuFe#2026)", "Le mot de passe doit contenir au moins 8 caractères, 1 majuscule, 1 minuscule, 1 chiffre et 1 caractère spécial (ex. ReavivaTuFe#2026)", "A senha deve ter no mínimo 8 caracteres, 1 maiúscula, 1 minúscula, 1 número e 1 caractere especial (ex.: ReavivaTuFe#2026)"], ["Escribe tu nombre.", "Enter your name.", "Écris ton nom.", "Escreva seu nome."], ["La edad máxima para registrarse es 90 años.", "The maximum age to register is 90.", "L'âge maximum pour s'inscrire est 90 ans.", "A idade máxima para se registrar é 90 anos."], ["Elige tu país 🌎", "Choose your country 🌎", "Choisis ton pays 🌎", "Escolha seu país 🌎"], ["Acepta los Términos de Servicio y la Política de Privacidad para crear tu cuenta.", "Accept the Terms of Service and Privacy Policy to create your account.", "Accepte les Conditions d'utilisation et la Politique de confidentialité pour créer ton compte.", "Aceite os Termos de Serviço e a Política de Privacidade para criar sua conta."], ["Marca la casilla «No soy un robot» 🤖", "Check the “I'm not a robot” box 🤖", "Coche la case « Je ne suis pas un robot » 🤖", "Marque a caixa «Não sou um robô» 🤖"], ["Creando tu cuenta…", "Creating your account…", "Création de ton compte…", "Criando sua conta…"], ["No se pudo crear la cuenta. Inténtalo de nuevo.", "Couldn't create the account. Try again.", "Impossible de créer le compte. Réessaie.", "Não foi possível criar a conta. Tente de novo."], ["No es una imagen válida", "Not a valid image", "Ce n'est pas une image valide", "Não é uma imagem válida"], ["Trivia de Sanación", "Healing Trivia", "Quiz de guérison", "Trivia de Cura"], ["Cargando la trivia…", "Loading trivia…", "Chargement du quiz…", "Carregando a trivia…"], ["▶ Jugar", "▶ Play", "▶ Jouer", "▶ Jogar"], ["▶ Jugar ahora (recarga 30 RV)", "▶ Play now (top up 30 RV)", "▶ Jouer maintenant (recharge 30 RV)", "▶ Jogar agora (recarga 30 RV)"], ["▶ Jugar (recarga 30 RV)", "▶ Play (top up 30 RV)", "▶ Jouer (recharge 30 RV)", "▶ Jogar (recarga 30 RV)"], ["Recarga RV desde tu perfil 💰", "Top up RV from your profile 💰", "Recharge des RV depuis ton profil 💰", "Recarregue RV pelo seu perfil 💰"], ["❤️ Tus corazones volvieron gratis", "❤️ Your hearts came back free", "❤️ Tes cœurs sont revenus gratuitement", "❤️ Seus corações voltaram grátis"], ["😔 No se pudo recargar. Inténtalo de nuevo.", "😔 Couldn't top up. Try again.", "😔 Recharge impossible. Réessaie.", "😔 Não foi possível recarregar. Tente de novo."], ["No se pudo validar la respuesta.", "Couldn't validate the answer.", "Impossible de valider la réponse.", "Não foi possível validar a resposta."], ["✅ ¡Correcto!", "✅ Correct!", "✅ Correct !", "✅ Correto!"], ["💡 Casi…", "💡 Almost…", "💡 Presque…", "💡 Quase…"], ["Confirmar respuesta", "Confirm answer", "Confirmer la réponse", "Confirmar resposta"], ["Ver mi resultado", "See my result", "Voir mon résultat", "Ver meu resultado"], ["Guardando tu resultado…", "Saving your result…", "Enregistrement de ton résultat…", "Salvando seu resultado…"], ["🔄 Jugar de nuevo", "🔄 Play again", "🔄 Rejouer", "🔄 Jogar de novo"], ["No se pudo cargar la trivia.", "Couldn't load trivia.", "Impossible de charger le quiz.", "Não foi possível carregar a trivia."], ["🏆 ¡Perfecto! Lo sabes todo de sanar.", "🏆 Perfect! You know everything about healing.", "🏆 Parfait ! Tu sais tout sur la guérison.", "🏆 Perfeito! Você sabe tudo sobre curar."], ["🌟 ¡Muy bien! Vas sanando y se nota.", "🌟 Great! You're healing and it shows.", "🌟 Très bien ! Tu guéris et ça se voit.", "🌟 Muito bem! Você está curando e dá para notar."], ["💛 Buen intento. Cada pregunta te acerca más.", "💛 Good try. Every question brings you closer.", "💛 Bel essai. Chaque question te rapproche.", "💛 Boa tentativa. Cada pergunta te aproxima mais."], ["🌱 Cada día se aprende algo nuevo. ¡Inténtalo de nuevo!", "🌱 Every day you learn something new. Try again!", "🌱 Chaque jour on apprend quelque chose. Réessaie !", "🌱 Todo dia se aprende algo novo. Tente de novo!"], ["ya casi vuelven", "they're almost back", "ils reviennent bientôt", "já quase voltam"], ["Sin RV esta vez — el premio es una vez por ciclo.", "No RV this time — the prize is once per cycle.", "Pas de RV cette fois — le prix est une fois par cycle.", "Sem RV desta vez — o prêmio é uma vez por ciclo."], ["💔 Tus corazones quedaron en 0 — sin regalía. Recarga con 30 RV o espera 48 horas.", "💔 Your hearts hit 0 — no prize. Top up with 30 RV or wait 48 hours.", "💔 Tes cœurs sont à 0 — pas de prix. Recharge 30 RV ou attends 48 heures.", "💔 Seus corações ficaram em 0 — sem prêmio. Recarregue com 30 RV ou espere 48 horas."], ["💔 Usaste todos tus intentos. Como estás en tus", "💔 You used all your attempts. Since you're in your", "💔 Tu as utilisé tous tes essais. Comme tu es dans tes", "💔 Você usou todas as suas tentativas. Como está nos seus"], ["7 días de prueba", "7-day trial", "7 jours d'essai", "7 dias de teste"], ["gratis (el", "free (on", "gratuitement (le", "grátis (em"], ["O espera gratis hasta el", "Or wait for free until", "Ou attends gratuitement jusqu'au", "Ou espere grátis até"], ["💔 Tus corazones están en 0. Al jugar se recargan automáticamente con", "💔 Your hearts are at 0. When you play they refill automatically with", "💔 Tes cœurs sont à 0. En jouant, ils se rechargent automatiquement avec", "💔 Seus corações estão em 0. Ao jogar, recarregam automaticamente com"], ["de tu saldo.", "from your balance.", "de ton solde.", "do seu saldo."], ["💔 Tus corazones están en 0 y no tienes suficientes RV (mínimo 30 RV).", "💔 Your hearts are at 0 and you don't have enough RV (minimum 30 RV).", "💔 Tes cœurs sont à 0 et tu n'as pas assez de RV (minimum 30 RV).", "💔 Seus corações estão em 0 e você não tem RV suficientes (mínimo 30 RV)."], ["Recarga tu cuenta desde", "Top up your account from", "Recharge ton compte dès", "Recarregue sua conta a partir de"], ["para seguir jugando.", "to keep playing.", "pour continuer à jouer.", "para continuar jogando."], ["10 preguntas sobre límites, amor propio y sanación. Tienes 3 corazones =", "10 questions about boundaries, self-love and healing. You have 3 hearts =", "10 questions sur les limites, l'amour de soi et la guérison. Tu as 3 cœurs =", "10 perguntas sobre limites, amor-próprio e cura. Você tem 3 corações ="], ["Cada error te quita", "Each mistake takes away", "Chaque erreur te retire", "Cada erro tira"], ["(medio corazón). Al terminar con al menos medio corazón, lo que queda va a tu saldo. Los corazones perdidos", "(half a heart). If you finish with at least half a heart, what's left goes to your balance. Lost hearts", "(un demi-cœur). Si tu termines avec au moins un demi-cœur, le reste va sur ton solde. Les cœurs perdus", "(meio coração). Ao terminar com pelo menos meio coração, o que resta vai para seu saldo. Os corações perdidos"], ["no se recuperan", "are not recovered", "ne se récupèrent pas", "não se recuperam"], ["al volver a jugar.", "when you play again.", "en rejouant.", "ao jogar de novo."], ["⚠️ Si te quedas con 0 corazones, no se aplicará la regalía.", "⚠️ If you end with 0 hearts, no prize will be applied.", "⚠️ Si tu termines avec 0 cœur, aucun prix ne sera appliqué.", "⚠️ Se ficar com 0 corações, o prêmio não será aplicado."], ["🎉 Ya ganaste", "🎉 You already earned", "🎉 Tu as déjà gagné", "🎉 Você já ganhou"], ["en este ciclo — puedes seguir jugando por puntos y racha.", "in this cycle — you can keep playing for points and streak.", "dans ce cycle — tu peux continuer à jouer pour les points et la série.", "neste ciclo — pode continuar jogando por pontos e sequência."], ["💔 Usaste todos tus intentos — sin regalía esta vez. En tus 7 días de prueba tus corazones", "💔 You used all your attempts — no prize this time. In your 7-day trial your hearts", "💔 Tu as utilisé tous tes essais — pas de prix cette fois. Pendant tes 7 jours d'essai, tes cœurs", "💔 Você usou todas as tentativas — sem prêmio desta vez. Nos seus 7 dias de teste, seus corações"], ["a tu saldo", "to your balance", "sur ton solde", "para seu saldo"], ["Los primeros 7 días son gratis. Continúa tu proceso completo con la membresía.", "The first 7 days are free. Continue your full process with the membership.", "Les 7 premiers jours sont gratuits. Continue tout ton processus avec l'abonnement.", "Os primeiros 7 dias são grátis. Continue seu processo completo com a assinatura."], ["Tienes acceso total hasta el", "You have full access until", "Tu as un accès total jusqu'au", "Você tem acesso total até"], [". Actualiza tu pago para no perder tu plan.", ". Update your payment so you don't lose your plan.", ". Mets à jour ton paiement pour ne pas perdre ta formule.", ". Atualize seu pagamento para não perder seu plano."], ["El pago de renovación de tu plan no pudo procesarse y el plazo de gracia terminó.", "Your plan renewal payment couldn't be processed and the grace period ended.", "Le paiement de renouvellement de ta formule n'a pas pu être traité et le délai de grâce est terminé.", "O pagamento de renovação do seu plano não pôde ser processado e o prazo de graça terminou."], ["Renueva tu plan para seguir usando Reaviva tu Fe.", "Renew your plan to keep using Reaviva tu Fe.", "Renouvelle ta formule pour continuer avec Reaviva tu Fe.", "Renove seu plano para continuar usando o Reaviva tu Fe."], ["¿Tu corazón necesita sanar?", "Does your heart need healing?", "Ton cœur a-t-il besoin de guérir ?", "Seu coração precisa curar?"], ["Basado en", "Based on", "Basé sur", "Baseado em"], ["tu historia", "your story", "ton histoire", "sua história"], ["tu relación", "your relationship", "ta relation", "seu relacionamento"], [". Responde con honestidad — no hay respuestas correctas, solo tu verdad de hoy.", ". Answer honestly — there are no right answers, only your truth today.", ". Réponds honnêtement — il n'y a pas de bonnes réponses, seulement ta vérité d'aujourd'hui.", ". Responda com honestidade — não há respostas certas, só sua verdade de hoje."], ["✅ ¡Solicitud enviada! Se cobraron", "✅ Request sent! Charged", "✅ Demande envoyée ! Débité", "✅ Solicitação enviada! Foram cobrados"], ["Tu respuesta:", "Your answer:", "Ta réponse :", "Sua resposta:"], ["Correcta:", "Correct:", "Correcte :", "Correta:"], ["de", "of", "sur", "de"], ["día", "day", "jour", "dia"], ["días", "days", "jours", "dias"], ["puntos", "points", "points", "pontos",["Escribe un correo válido.", "Enter a valid email.", "Écris un e-mail valide.", "Escreva um e-mail válido."],["Entrando…", "Signing in…", "Connexion…", "Entrando…"],["Elige si eres hombre o mujer 👆", "Choose whether you're a man or a woman 👆", "Choisis si tu es un homme ou une femme 👆", "Escolha se você é homem ou mulher 👆"],["/ 500 caracteres mínimos", "/ 500 minimum characters", "/ 500 caractères minimum", "/ 500 caracteres mínimos"],["/ 500 palabras mínimas", "/ 500 minimum words", "/ 500 mots minimum", "/ 500 palavras mínimas"],["palabras", "words", "mots", "palavras"],["caracteres en tu historia 📝", "characters in your story 📝", "caractères dans ton histoire 📝", "caracteres na sua história 📝"],["palabras en el ejercicio ✍️", "words in the exercise ✍️", "mots dans l'exercice ✍️", "palavras no exercício ✍️"],["para continuar", "to continue", "pour continuer", "para continuar"],["Falta:", "Missing:", "Il manque :", "Falta:"],["Te falta:", "You still need:", "Il te manque :", "Falta para você:"]]];
const I18N_PHRASES = { en:{}, fr:{}, pt:{} };
(function buildPhrases(){
  const strip = x => String(x||"").replace(/<[^>]+>/g,"").trim();
  // Reutilizar las claves existentes: valor es -> valor en/fr/pt.
  ["en","fr","pt"].forEach(lang=>{
    Object.keys(I18N.es).forEach(k=>{
      const es = strip(I18N.es[k]), tr = strip(I18N[lang] && I18N[lang][k]);
      if(es && tr && es !== tr) I18N_PHRASES[lang][es] = tr;
    });
  });
  I18N_PHRASE_ROWS.forEach(r=>{
    if(r[1]) I18N_PHRASES.en[r[0]] = r[1];
    if(r[2]) I18N_PHRASES.fr[r[0]] = r[2];
    if(r[3]) I18N_PHRASES.pt[r[0]] = r[3];
  });
})();
/* Patrones con números/nombres variables. */
const I18N_PATTERNS = [
  [/^Día (\d+) de 30 · (.+)$/, {en:"Day $1 of 30 · $2", fr:"Jour $1 sur 30 · $2", pt:"Dia $1 de 30 · $2"}],
  [/^Día (\d+) · Fase 2 · Ciclo (\d+) — (.+) · Día (\d+) de 7 del ciclo$/, {en:"Day $1 · Phase 2 · Cycle $2 — $3 · Day $4 of 7 of the cycle", fr:"Jour $1 · Phase 2 · Cycle $2 — $3 · Jour $4 sur 7 du cycle", pt:"Dia $1 · Fase 2 · Ciclo $2 — $3 · Dia $4 de 7 do ciclo"}],
  [/^Día (\d+) · (.+)$/, {en:"Day $1 · $2", fr:"Jour $1 · $2", pt:"Dia $1 · $2"}],
  [/^Día (\d+)$/, {en:"Day $1", fr:"Jour $1", pt:"Dia $1"}],
  [/^Continuar mi día (\d+) →$/, {en:"Continue my day $1 →", fr:"Continuer mon jour $1 →", pt:"Continuar meu dia $1 →"}],
  [/^Ciclo (\d+) · (.+)$/, {en:"Cycle $1 · $2", fr:"Cycle $1 · $2", pt:"Ciclo $1 · $2"}],
  [/^Ciclo (\d+)$/, {en:"Cycle $1", fr:"Cycle $1", pt:"Ciclo $1"}],
  [/^Fase 2 · (.+)$/, {en:"Phase 2 · $1", fr:"Phase 2 · $1", pt:"Fase 2 · $1"}],
  [/^🔴 (\d+) en línea$/, {en:"🔴 $1 online", fr:"🔴 $1 en ligne", pt:"🔴 $1 online"}],
  [/^Hola,? (.+)$/, {en:"Hello, $1", fr:"Bonjour, $1", pt:"Olá, $1"}],
  [/^Pregunta (\d+) de (\d+) · ✨ (\d+) puntos$/, {en:"Question $1 of $2 · ✨ $3 points", fr:"Question $1 sur $2 · ✨ $3 points", pt:"Pergunta $1 de $2 · ✨ $3 pontos"}],
  [/^⭐ Mejor: (\d+)$/, {en:"⭐ Best: $1", fr:"⭐ Meilleur : $1", pt:"⭐ Melhor: $1"}],
  [/^🔥 Racha: (\d+) días?$/, {en:"🔥 Streak: $1 days", fr:"🔥 Série : $1 jours", pt:"🔥 Sequência: $1 dias"}],
  [/^💎 Saldo: (\d+) RV$/, {en:"💎 Balance: $1 RV", fr:"💎 Solde : $1 RV", pt:"💎 Saldo: $1 RV"}],
  [/^(\d+) de (\d+) correctas · Mejor: (\d+) · 🔥 Racha: (\d+) días?$/, {en:"$1 of $2 correct · Best: $3 · 🔥 Streak: $4 days", fr:"$1 sur $2 correctes · Meilleur : $3 · 🔥 Série : $4 jours", pt:"$1 de $2 corretas · Melhor: $3 · 🔥 Sequência: $4 dias"}],
  [/^vuelven en (\d+) h (\d+) min$/, {en:"they come back in $1 h $2 min", fr:"ils reviennent dans $1 h $2 min", pt:"voltam em $1 h $2 min"}],
  [/^vuelven en (\d+) min$/, {en:"they come back in $1 min", fr:"ils reviennent dans $1 min", pt:"voltam em $1 min"}],
  [/^✨ (\d+) puntos$/, {en:"✨ $1 points", fr:"✨ $1 points", pt:"✨ $1 pontos"}],
  [/^\+(\d+) RV$/, {en:"+$1 RV", fr:"+$1 RV", pt:"+$1 RV"}],
  [/^(\d+) días$/, {en:"$1 days", fr:"$1 jours", pt:"$1 dias"}],
  [/^(\d+) día$/, {en:"$1 day", fr:"$1 jour", pt:"$1 dia"}],
  [/^Completa el día (\d+) primero 🔒$/, {en:"Complete day $1 first 🔒", fr:"Termine d'abord le jour $1 🔒", pt:"Complete o dia $1 primeiro 🔒"}],
  [/^(\d+) caracteres en tu historia 📝$/, {en:"$1 characters in your story 📝", fr:"$1 caractères dans ton histoire 📝", pt:"$1 caracteres na sua história 📝"}],
  [/^(\d+) palabras en el ejercicio ✍️$/, {en:"$1 words in the exercise ✍️", fr:"$1 mots dans l'exercice ✍️", pt:"$1 palavras no exercício ✍️"}],
  [/^¿Eliminar (\d+) mensaje\(s\)\? Los tuyos se borran para ambos; los recibidos, solo de tu vista\.$/, {en:"Delete $1 message(s)? Yours are deleted for both; received ones only from your view.", fr:"Supprimer $1 message(s) ? Les tiens sont supprimés pour les deux ; les reçus, seulement de ta vue.", pt:"Excluir $1 mensagem(ns)? As suas são apagadas para ambos; as recebidas, só da sua vista."}],
  [/^(\d+) mensaje\(s\) eliminados$/, {en:"$1 message(s) deleted", fr:"$1 message(s) supprimés", pt:"$1 mensagem(ns) excluídas"}],
  [/^(\d+) seleccionados$/, {en:"$1 selected", fr:"$1 sélectionnés", pt:"$1 selecionados"}],
];
function translatePhrase(text, lang){
  lang = lang || getLang();
  if(lang === "es" || !text) return text;
  const dict = I18N_PHRASES[lang] || {};
  const trimmed = String(text).trim();
  if(dict[trimmed]) return dict[trimmed];
  for(const [re, tpl] of I18N_PATTERNS){
    if(re.test(trimmed) && tpl[lang]) return trimmed.replace(re, tpl[lang]);
  }
  // Frases largas dentro de nodos mixtos (texto + datos).
  let out = trimmed, changed = false;
  Object.keys(dict).filter(k=>k.length>=14 && out.includes(k))
    .sort((a,b)=>b.length-a.length)
    .forEach(k=>{ if(out.includes(k)){ out = out.split(k).join(dict[k]); changed = true; } });
  return changed ? out : text;
}
/* Traduce nodos de texto y atributos visibles. Guarda el original
   español por nodo para poder volver si el dispositivo pasa a español.
   No toca script/style ni campos donde el usuario escribe su texto. */
const _i18nOriginals = new WeakMap();
const _i18nAttrOriginals = new WeakMap();
let _i18nApplying = false;
function applyPhraseTranslations(root){
  if(_i18nApplying || typeof document === "undefined") return;
  const lang = getLang();
  _i18nApplying = true;
  try{
    const scope = root && root.nodeType === 1 ? root : document.body;
    if(!scope) return;
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(node){
        const p = node.parentElement;
        if(!p) return NodeFilter.FILTER_REJECT;
        const tag = p.tagName;
        if(tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA" || tag === "OPTION") return NodeFilter.FILTER_REJECT;
        if(p.closest && p.closest("[data-no-i18n]")) return NodeFilter.FILTER_REJECT;
        return node.nodeValue && node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    const nodes = [];
    while(walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node=>{
      if(!_i18nOriginals.has(node)) _i18nOriginals.set(node, node.nodeValue);
      const original = _i18nOriginals.get(node);
      const lead = (original.match(/^\s*/) || [""])[0];
      const tail = (original.match(/\s*$/) || [""])[0];
      const core = original.trim();
      const translated = lang === "es" ? core : translatePhrase(core, lang);
      const next = lead + translated + tail;
      if(node.nodeValue !== next) node.nodeValue = next;
    });
    scope.querySelectorAll("[placeholder],[title],[aria-label]").forEach(el=>{
      ["placeholder","title","aria-label"].forEach(attr=>{
        if(!el.hasAttribute(attr)) return;
        let saved = _i18nAttrOriginals.get(el);
        if(!saved){ saved = {}; _i18nAttrOriginals.set(el, saved); }
        if(!(attr in saved)) saved[attr] = el.getAttribute(attr);
        const original = saved[attr];
        const next = lang === "es" ? original : translatePhrase(original, lang);
        if(el.getAttribute(attr) !== next) el.setAttribute(attr, next);
      });
    });
  }catch(e){ /* la traducción nunca debe romper la app */ }
  _i18nApplying = false;
}
let _i18nObserver = null, _i18nTimer = null;
function watchPhraseTranslations(){
  if(_i18nObserver || typeof MutationObserver === "undefined" || !document.body) return;
  _i18nObserver = new MutationObserver(()=>{
    if(_i18nApplying) return;
    clearTimeout(_i18nTimer);
    _i18nTimer = setTimeout(()=>applyPhraseTranslations(), 30);
  });
  _i18nObserver.observe(document.body, { childList:true, subtree:true, characterData:true });
}

/* ---------- helpers ---------- */
/* SOLO idioma del dispositivo/navegador (decisión de Georges,
   24 dic 2026): sin selector manual y sin elección guardada.
   Se revisa navigator.languages en orden; primer idioma soportado
   (es/en/fr/pt) manda. Cambiar el idioma del dispositivo cambia la app. */
function getLang(){
  try{
    const langs = (navigator.languages && navigator.languages.length)
      ? navigator.languages : [navigator.language || "es"];
    for(const raw of langs){
      const b = String(raw || "").slice(0,2).toLowerCase();
      if(I18N[b]) return b;
    }
  }catch(e){}
  return "es";
}
/* Compatibilidad: ya no hay selector; setLang no guarda nada y solo
   reaplica el idioma del dispositivo. */
function setLang(){
  try{ localStorage.removeItem("reaviva_lang"); }catch(e){}
  applyI18n();
  // Re-renderizar el contenido dinámico visible (chat, perfil, etc.).
  try{
    if(typeof switchTab === "function"){
      const active = document.querySelector(".tab.active");
      if(active && active.dataset.tab) switchTab(active.dataset.tab);
    }
  }catch(e){}
}
/* t('clave') → texto traducido; {d} y {n} se reemplazan con params. */
function t(key, params){
  const lang = getLang();
  let s = (I18N[lang] && I18N[lang][key]) || I18N.es[key] || key;
  if(params){
    Object.keys(params).forEach(k => { s = s.split("{"+k+"}").join(params[k]); });
  }
  return s;
}
/* Aplica traducciones a todo [data-i18n] y [data-i18n-ph] del DOM. */
function applyI18n(){
  document.querySelectorAll("[data-i18n]").forEach(el => {
    el.innerHTML = t(el.getAttribute("data-i18n"));
  });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => {
    el.setAttribute("placeholder", t(el.getAttribute("data-i18n-ph")));
  });
  document.querySelectorAll("[data-i18n-title]").forEach(el => {
    el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
  });
  // Sin selector manual: ocultar cualquier selector de idioma viejo.
  document.querySelectorAll(".lang-opt").forEach(b => { b.style.display = "none"; });
  document.querySelectorAll("[data-i18n=\"footer.lang\"]").forEach(b => { b.style.display = "none"; });
  applyPhraseTranslations();
  watchPhraseTranslations();
  // Actualizar <html lang>.
  try{ document.documentElement.lang = getLang(); }catch(e){}
}
