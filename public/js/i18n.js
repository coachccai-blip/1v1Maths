// Textes de l'interface. Français en V1 ; ajouter une langue = ajouter un dictionnaire.
const fr = {
  'app.name': '1v1 Maths',

  'nav.home': 'Accueil', 'nav.friends': 'Amis', 'nav.stats': 'Stats', 'nav.profile': 'Profil',

  'common.ok': 'OK', 'common.yes': 'Oui', 'common.cancel': 'Annuler', 'common.back': 'Retour', 'common.play': 'Jouer',
  'common.save': 'Enregistrer', 'common.saved': 'Enregistré', 'common.add': 'Ajouter', 'common.share': 'Partager',
  'common.accept': 'Accepter', 'common.decline': 'Refuser', 'common.done': 'C’est fait', 'common.optional': '(facultatif)',
  'common.linkCopied': 'Lien copié', 'common.shareTitle': 'Copie ce lien', 'common.offline': 'Tu es hors ligne : entraînement et bots restent jouables.',
  'common.backOnline': 'De retour en ligne', 'wdl': '{w} V · {l} D · {d} N',

  'auth.tagline': 'Le duel de calcul mental. Plus juste, plus vite.',
  'auth.signup': 'Créer un compte', 'auth.login': 'Se connecter',
  'auth.pseudo': 'Pseudo', 'auth.pseudoPh': '3 à 16 caractères', 'auth.email': 'E-mail',
  'auth.password': 'Mot de passe', 'auth.passwordPh': '6 caractères minimum', 'auth.avatar': 'Choisis ton avatar',
  'auth.minor': 'J’ai moins de 15 ans', 'auth.consent': 'Un parent a donné son accord pour les fonctions entre amis',
  'auth.create': 'C’est parti !', 'auth.loginId': 'Pseudo ou e-mail', 'auth.loginBtn': 'Se connecter',
  'auth.privacy': 'Pas de photo, pas de messagerie. Tes données servent uniquement au jeu.',
  'auth.expired': 'Ta session a expiré, reconnecte-toi.',

  'home.level': 'Niv. {n}', 'home.streakTitle': 'Série de jours joués', 'home.streakAria': 'Série : {n} jours',
  'home.training': 'Entraînement', 'home.trainingSub': 'À ton rythme, sans pression',
  'home.bots': 'Duel contre un bot', 'home.botsSub': '{n}/5 bots battus · jouable hors ligne',
  'home.friends': 'Duel entre amis', 'home.friendsSub': '{n} ami(s) en ligne · temps réel',
  'home.daily': 'Défi du jour', 'home.dailySub': '20 questions, les mêmes pour tout le monde',
  'home.dailyDone': 'Fait : {c}/20 en {time} · compare avec tes amis',
  'home.review': 'Réviser mes erreurs', 'home.pendingInvites': '{n} invitation(s) en attente !',
  'home.pendingSync': 'Progression enregistrée sur l’appareil, synchronisation au retour du réseau.',

  'setup.ops': 'Opérations', 'setup.level': 'Niveau', 'setup.format': 'Format', 'setup.mixed': 'Mixte',
  'setup.mixedHint': 'Mode mixte : les opérations cochées sont tirées au hasard.',
  'setup.example': 'Exemple :', 'setup.levelN': 'niv. {n}', 'setup.levelShort': 'N{n}',
  'setup.pickOp': 'Choisis au moins une opération',

  'op.add': 'Addition', 'op.sub': 'Soustraction', 'op.mul': 'Multiplication', 'op.div': 'Division',
  'level.1': 'Découverte', 'level.2': 'Facile', 'level.3': 'Moyen', 'level.4': 'Difficile',

  'format.q10': '10 questions', 'format.q20': '20 questions', 'format.t60': '60 s chrono',
  'format.race': 'Course', 'format.timed': 'Contre la montre', 'format.sudden': 'Mort subite',
  'format.raceN': 'Course à {n}', 'format.timedS': '{s} s chrono', 'format.countN': '{n} questions',
  'format.nCorrect': '{n} bonnes', 'format.target': 'Objectif',
  'format.help.race': 'Le premier à {n} bonnes réponses gagne (90 s max). Une erreur bloque 1 s.',
  'format.help.timed': 'Le plus de bonnes réponses en 60 s gagne.',
  'format.help.sudden': 'Course à {n}, mais la première erreur élimine.',

  'training.title': 'Entraînement',

  'bots.title': 'Bots', 'bots.lead': 'Bats un bot pour débloquer le suivant. Ils jouent sur ton appareil, même hors ligne.',
  'bots.levels': 'niveau {l}', 'bots.speed': '{s} à {e} s', 'bots.unlockBy': 'Bats {name} pour le débloquer',
  'bots.adaptive': 'Bot adaptatif', 'bots.mirrorSub': 'S’adapte à toi pour viser 50 % de victoires',
  'bots.lockedToast': 'Ce bot est encore verrouillé', 'bots.fight': 'Affronter {name}',
  'bots.rules': 'Course à 10 bonnes réponses, 90 s max. Même série de questions pour vous deux.',
  'bot.tag.pip': 'débutant', 'bot.tag.nova': 'facile', 'bot.tag.atlas': 'moyen', 'bot.tag.vega': 'difficile', 'bot.tag.zero': 'expert', 'bot.tag.miroir': 'adaptatif',
  'bots.intro.pip': 'Pip prend son temps… mais ne le sous-estime pas !',
  'bots.intro.nova': 'Nova brille sur les tables. À toi de suivre.',
  'bots.intro.atlas': 'Atlas est solide comme un roc et ne lâche rien.',
  'bots.intro.vega': 'Vega calcule à la vitesse de l’éclair.',
  'bots.intro.zero': 'Zero ne se trompe presque jamais. Le boss final.',
  'bots.intro.miroir': 'Miroir copie ton niveau : chaque match se joue à rien.',

  'game.aria': 'Partie en cours', 'game.quit': 'Quitter la partie', 'game.you': 'Toi', 'game.keypad': 'Pavé numérique',
  'game.erase': 'Effacer', 'game.validate': 'Valider', 'game.go': 'GO !', 'game.qOf': 'Question {i}/{n}',
  'game.penalty': 'Raté ! 1 s de pénalité', 'game.eliminated': 'Éliminé !', 'game.waitingOpp': 'En attente de l’adversaire…',
  'game.quitTitle': 'Quitter la partie ?', 'game.quitBody': 'Ta progression dans cette partie sera perdue.',
  'game.quitFriend': 'Ton adversaire gagnera par forfait.', 'game.quitOk': 'Quitter',

  'results.win': 'Victoire !', 'results.loss': 'Défaite', 'results.draw': 'Match nul', 'results.finished': 'Série terminée !',
  'results.placementDone': 'Test terminé !', 'results.byForfeit': 'Victoire par forfait', 'results.abandon': 'Tu as abandonné',
  'results.soloLine': '{c} bonnes réponses sur {a} tentatives · {time}',
  'results.precision': 'Précision', 'results.avgTime': 'Temps moyen', 'results.mistakes': 'Questions ratées',
  'results.noMistakes': 'Aucune erreur, bravo ! 🎯', 'results.rematch': 'Revanche', 'results.again': 'Rejouer',
  'results.back': 'Retour', 'results.unlocked': '{name} débloqué', 'results.tooShort': 'Match trop court (< 15 s) : non classé.',
  'results.suspicious': 'Score anormal détecté chez l’adversaire : signalé.',

  'placement.title': 'Test de niveau', 'placement.lead': '30 secondes de calculs qui s’adaptent à toi, pour te proposer le bon niveau et le bon bot.',
  'placement.start': 'Lancer le test', 'placement.skip': 'Plus tard', 'placement.reco': 'Notre conseil',
  'placement.recoLevel': 'Niveau d’exercices : {n} – {label}', 'placement.recoBot': 'Bot à affronter : {name}',
  'placement.fightReco': 'Affronter ce bot',

  'daily.board': 'Classement du jour', 'daily.replayNote': 'Rejouer ne change pas ton score officiel du jour.',
  'daily.noFriends': 'Ajoute des amis pour comparer vos scores.', 'daily.noneYet': 'Personne n’a encore joué le défi du jour.',

  'review.title': 'Réviser mes erreurs', 'review.lead': 'Une série construite avec les calculs que tu rates le plus souvent.',
  'review.missed': 'raté {n}×', 'review.start': 'Commencer la révision', 'review.none': 'Aucune erreur à réviser pour l’instant !',

  'async.title': 'Défi asynchrone', 'async.share': 'Ton score : {c} en {time}. Envoie le défi : ton ami a 24 h pour faire mieux sur la même série.',
  'async.shareBtn': 'Envoyer le défi', 'async.shareText': '{name} te défie au calcul mental sur 1v1 Maths !',
  'async.invalid': 'Lien de défi invalide', 'async.expired': 'Ce défi a expiré (24 h)',
  'async.received': '{name} te défie !', 'async.receivedLead': '{ops} · niveau {level} · course à 10. Affronte son fantôme sur la même série.',
  'async.timeLeft': 'Il te reste {h} h {m} min', 'async.accept': 'Relever le défi',

  'stats.title': 'Statistiques', 'stats.precision': 'précision', 'stats.speed': 'par bonne rép.', 'stats.correct': 'justes',
  'stats.trend': 'Vitesse sur 30 jours', 'stats.notEnough': 'Pas encore assez de données', 'stats.sparkLabel': 'Évolution du temps moyen',
  'stats.vsBots': 'Contre les bots', 'stats.vsFriends': 'Contre les amis', 'stats.weak': 'Points faibles',
  'stats.noWeak': 'Aucun point faible repéré pour l’instant.', 'stats.h2h': 'Face-à-face',

  'profile.title': 'Profil', 'profile.changeAvatar': 'Changer d’avatar', 'profile.friendCode': 'Code ami :',
  'profile.botsBeaten': 'bots battus', 'profile.bestStreak': 'meilleure série', 'profile.career': 'Carrière',
  'profile.badges': 'Badges', 'profile.parental': 'Contrôle parental',
  'profile.parentalNote': 'Sans accord parental, les fonctions entre amis sont désactivées. Ton profil n’est jamais trouvable par pseudo.',
  'profile.redoPlacement': 'Refaire le test de niveau', 'profile.changePassword': 'Changer de mot de passe',
  'profile.oldPassword': 'Mot de passe actuel', 'profile.newPassword': 'Nouveau mot de passe', 'profile.passwordChanged': 'Mot de passe modifié',
  'profile.logout': 'Se déconnecter', 'profile.logoutConfirm': 'Ta progression est sauvegardée sur ton compte.',
  'profile.delete': 'Supprimer mon compte', 'profile.deleteBody': 'Toutes tes données seront effacées définitivement.',
  'profile.deleteOk': 'Supprimer', 'profile.deleted': 'Compte supprimé',

  'settings.title': 'Réglages', 'settings.autoValidate': 'Validation automatique de la réponse', 'settings.sound': 'Sons',
  'settings.vibration': 'Vibrations', 'settings.colorblind': 'Mode daltonien', 'settings.contrast': 'Contraste élevé',

  'badge.first': 'Premier pas', 'badge.add100': '100 additions', 'badge.sub100': '100 soustractions',
  'badge.mul100': '100 multiplications', 'badge.div100': '100 divisions', 'badge.duel10': '10 duels gagnés',
  'badge.zero': 'Zero vaincu', 'badge.streak7': '7 jours d’affilée', 'badge.friendWin': 'Victoire entre amis',
  'badge.daily': 'Défi du jour', 'badge.perfect': 'Sans faute (20)', 'badge.flash': 'Éclair',

  'friends.title': 'Amis', 'friends.minorLocked': 'Les duels entre amis nécessitent l’accord d’un parent. Tu peux l’activer dans ton profil.',
  'friends.createRoom': 'Créer un salon', 'friends.joinRoom': 'Rejoindre', 'friends.async': 'Défi 24 h',
  'friends.requests': 'Demandes d’ami', 'friends.wantsToAdd': 'veut devenir ton ami',
  'friends.tab.friends': 'Mes amis', 'friends.tab.board': 'Classements',
  'friends.online': 'en ligne', 'friends.offline': 'hors ligne', 'friends.line': 'Elo {elo} · niv. {lv}', 'friends.h2h': 'toi {w} – {l}',
  'friends.challenge': 'Défier', 'friends.options': 'Options pour {name}',
  'friends.empty': 'Pas encore d’amis. Partage ton code ou ajoute un pseudo !',
  'friends.add': 'Ajouter un ami', 'friends.addPh': 'Pseudo ou code ami', 'friends.myCode': 'Mon code ami',
  'friends.shareText': 'Ajoute-moi sur 1v1 Maths ! Mon code ami : {code}', 'friends.addFromLink': 'Envoyer une demande d’ami au code {code} ?',
  'friends.accepted': 'Nouvel ami ajouté !',
  'friends.req.sent': 'Demande envoyée', 'friends.req.friends': 'Vous êtes maintenant amis !', 'friends.req.already': 'Vous êtes déjà amis',
  'friends.remove': 'Retirer', 'friends.block': 'Bloquer',
  'friends.removeConfirm': 'Retirer {name} de tes amis ?', 'friends.blockConfirm': 'Bloquer {name} ? Tu ne recevras plus ses demandes ni ses invitations.',
  'friends.offlineNotice': 'Hors ligne : les fonctions entre amis reviendront avec le réseau.',
  'friends.board.elo': 'Classement Elo', 'friends.board.week': 'Cette semaine', 'friends.board.weekNote': 'Points Elo gagnés depuis lundi (remise à zéro chaque lundi).',
  'friends.board.daily': 'Défi du jour',

  'invite.title': '{name} te défie !', 'invite.expires': 'Expire dans {s} s', 'invite.expired': 'Invitation expirée',

  'lobby.title': 'Salle d’attente', 'lobby.code': 'Code du salon', 'lobby.copyCode': 'Copier', 'lobby.shareLink': 'Inviter',
  'lobby.codeCopied': 'Code copié', 'lobby.shareText': '{name} t’attend pour un duel sur 1v1 Maths ! Code : {code}',
  'lobby.enterCode': 'Code à 6 caractères', 'lobby.join': 'Rejoindre', 'lobby.badCode': 'Code invalide (6 caractères)',
  'lobby.connecting': 'Connexion au salon…', 'lobby.waitingGuest': 'En attente d’un adversaire…',
  'lobby.settings': 'Règles du match', 'lobby.hostDecides': '(choisies par l’hôte)',
  'lobby.ranked': 'Match classé', 'lobby.rankedHelp': 'Compte pour l’Elo si vous l’activez tous les deux.',
  'lobby.wantsRanked': 'classé', 'lobby.isReady': 'Prêt', 'lobby.notReady': 'Pas prêt',
  'lobby.ready': 'Je suis prêt !', 'lobby.cancelReady': 'Annuler « prêt »',
  'lobby.invited': 'Invitation envoyée à {name} (60 s)…', 'lobby.inviteExpired': '{name} n’a pas répondu. Partage le code !',
  'lobby.declined': '{name} a refusé ton invitation', 'lobby.notFound': 'Salon introuvable. Vérifie le code.',
  'lobby.netError': 'Impossible d’ouvrir le salon. Vérifie ta connexion.', 'lobby.full': 'Ce salon est déjà complet.',
  'lobby.oppLeft': 'Ton adversaire a quitté le salon.', 'lobby.connLost': 'Connexion perdue avec l’hôte.',
  'lobby.leaveTitle': 'Quitter le salon ?', 'lobby.leaveBody': 'Ton adversaire sera prévenu.', 'lobby.leave': 'Quitter',

  'error.network': 'Pas de connexion au serveur.',
  'error.no_backend': 'Le serveur (Netlify Functions) n’est pas déployé sur ce site.',
  'error.server': 'Oups, une erreur est survenue. Réessaie.',
  'error.auth': 'Session expirée, reconnecte-toi.',
  'error.pseudo_invalid': 'Pseudo : 3 à 16 lettres, chiffres, - ou _.',
  'error.email_invalid': 'Adresse e-mail invalide.',
  'error.password_short': 'Mot de passe : 6 caractères minimum.',
  'error.pseudo_taken': 'Ce pseudo est déjà pris.',
  'error.email_taken': 'Cet e-mail est déjà utilisé.',
  'error.missing': 'Remplis tous les champs.',
  'error.too_many': 'Trop de tentatives. Réessaie dans 10 minutes.',
  'error.bad_credentials': 'Identifiant ou mot de passe incorrect.',
  'error.social_disabled': 'Fonctions entre amis désactivées (accord parental requis).',
  'error.not_found': 'Joueur introuvable.',
  'error.not_friend': 'Ce joueur n’est pas dans tes amis.',
  'error.bad_room': 'Code de salon invalide.',
  'error.too_large': 'Données trop volumineuses.',
};

const dict = fr;

/** Traduit une clé ; {param} est remplacé. `fallback` si la clé est absente. */
export function t(key, params = {}, fallback) {
  let s = dict[key];
  if (s == null) s = fallback ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ''));
}

/** Traduit les éléments statiques marqués data-i18n dans index.html. */
export function applyStaticTexts() {
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
}
