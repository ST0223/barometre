# Agents de BAROMAKER

Ce document décrit les agents à ajouter à BAROMAKER. Chaque agent part des fichiers importés ou produits et les adapte à l'étude en cours : son thème, ses pays, ses secteurs, ses profils, ses indicateurs et son vocabulaire.

Il sert de cahier des charges. On développe les agents un par un, dans l'ordre de la section « Ordre de réalisation ».

> **État au 24/12/2026.** Quatre agents sont en service, à la demande de l'utilisateur : **cadrage** (agent 3
> ci-dessous), **échantillonnage** (nouveau), **questionnaire** (relecture et reformulation des questions, à la place
> de l'agent 1 de conception) et **apurement** (agent 5, étendu au nettoyage de la base : doublons, valeurs
> inhabituelles, incohérences, questionnaires incomplets). Ils sont décrits dans le README et dans Paramètres.
> La confection du questionnaire sur la plateforme est **conservée** : l'agent du questionnaire l'améliore. Restent à
> faire : l'agent de correspondance d'une base (4), l'agent de lecture du formulaire (2) et l'agent de rédaction (6).

---

## 1. Ce qui change dans la plateforme

**On retire la confection du questionnaire.** Le questionnaire se conçoit dans Kobo, et la plateforme ne refait plus ce travail. Disparaissent :

- la construction des questions à partir des indicateurs de la note de cadrage ;
- l'éditeur de questions (onglet « Questions »).

**On garde :**

| Ce qu'on importe | Où | Pour quoi |
|---|---|---|
| Note de cadrage (Word), avec ou sans questionnaire | Création de l'étude | Fiche, contexte, objectifs, indicateurs |
| Formulaire Kobo (XLSForm) | Étape Questionnaire | Questionnaire de référence de l'étude |
| Base des réponses (CSV ou Excel), par exemple l'export d'Atmos | Collecte, source « Fichier d'export » | Tableau de bord, apurement, indicateurs, rapport |

**L'étape Questionnaire ne garde que quatre onglets :**

- Formulaire : importer le formulaire Kobo, ou demander une proposition à l'agent 1 ;
- Aperçu ;
- Pré-test ;
- Livrables : questionnaire Word et dictionnaire des variables, tirés du formulaire.

**Les études déjà faites** gardent leur questionnaire actuel. Il reste lisible et exploitable, mais on ne le modifie plus sur la plateforme : pour le changer, on importe un formulaire Kobo.

---

## 2. Règles communes à tous les agents

1. **L'agent propose, le chargé d'études décide.** Aucun agent n'écrit directement dans l'étude. Chacun produit une *proposition*, affichée à l'écran avec ce qui change (avant → après). Rien ne s'applique tant qu'on n'a pas cliqué sur « Appliquer ». On peut aussi tout refuser, ou modifier une ligne avant d'appliquer.
2. **Tout reste tracé et annulable.** Chaque proposition appliquée est inscrite au journal de l'étude, avec le nom de l'agent. Pour l'apurement, les corrections passent par le mécanisme existant : motif, annulation possible, réponses brutes jamais modifiées.
3. **La plateforme vérifie l'agent.** Avant d'afficher une proposition, le code contrôle qu'elle tient debout. Une variable citée doit exister dans le formulaire, un code dans la liste de choix, un indicateur dans la note de cadrage. Ce qui ne passe pas ce contrôle est écarté et signalé, jamais appliqué.
4. **Les règles actuelles restent en secours.** Sans clé Anthropic, si l'IA est désactivée ou si l'appel échoue, la plateforme utilise les règles fixes d'aujourd'hui. Rien ne se bloque.
5. **L'agent ne voit que ce dont il a besoin.**
   - Jamais les coordonnées des répondants : téléphone, mail, nom de l'entreprise, nom de la personne.
   - Pour une base, l'agent ne reçoit que les noms des colonnes et un échantillon de leurs valeurs distinctes (20 au plus par colonne), jamais la base entière.
   - Les clés d'API ne sortent jamais de la plateforme.
6. **On sait où chaque agent fonctionne.** La clé Anthropic est aujourd'hui sur le PC seulement, donc les agents ne fonctionnent que sur le PC. En ligne, la plateforme utilise les règles fixes, jusqu'à ce qu'on décide d'y mettre une clé.
7. **Une seule façon d'appeler l'IA.** Tous les agents passent par `datatym/llm.py` (`generer_json`, avec un schéma JSON strict). Chaque agent est un module `datatym/agents/<nom>.py` qui expose deux fonctions :
   - `proposer(projet, …)`, qui renvoie la proposition vérifiée ;
   - `appliquer(projet, proposition)`.

---

## 3. Les agents

### Agent 1 — Conception du formulaire *(facultatif)*

**Rôle.** Proposer un premier formulaire Kobo à partir de la note de cadrage, à reprendre et à finir dans Kobo.

- **Entrées :**
  - fiche de l'étude : thème, pays, secteurs, cible, mode, durée plafond ;
  - indicateurs et profils de la note de cadrage ;
  - banque de questions Datatym ;
  - éventuellement, le formulaire d'une vague précédente.
- **Sortie :** un fichier XLSForm (feuilles survey, choices, settings) à télécharger. Il contient :
  - consentement et identification (pays, secteur, fonction, collecteur) ;
  - une question par indicateur, avec des conditions par profil ;
  - les listes de pays et de secteurs de l'étude ;
  - les questions de rappel : accord, entreprise, téléphone.
- **Contrôles :** le fichier se relit avec l'import XLSForm existant sans erreur. Chaque indicateur actif a sa question. La durée estimée reste sous le plafond.
- **Où :** étape Questionnaire, onglet Formulaire, bouton « Proposer un formulaire ».
- **Ce qu'il remplace :** la construction automatique des questions (`construire_questions` dans `etapes/questionnaire.py`).

### Agent 2 — Lecture du formulaire importé

**Rôle.** Comprendre un formulaire Kobo importé et le rattacher aux concepts de l'étude.

- **Entrées :**
  - le formulaire : questions, types, listes de choix, conditions, calculs ;
  - la fiche de l'étude et la note de cadrage, si elle existe.
- **Sortie :**
  - **Le rôle de chaque question clé :** consentement, pays (ou zone), secteur, fonction (profil), collecteur, questions de contact, durée.
  - **Les profils de l'étude**, tirés de la question fonction, en signalant les choix hors cible (par exemple « Autre fonction »).
  - **Les indicateurs :** quelle question mesure quoi, avec son type (jugement, évolution, perspective, satisfaction, intention, choix multiple ou unique), son sens (positif ou négatif) et sa place dans l'indice synthétique.
  - **Les sections du questionnaire** et leur thème.
  - **Les écarts avec la note de cadrage :** indicateur sans question, question sans indicateur.
- **Contrôles :** chaque rôle désigne une question qui existe, avec le bon type (par exemple, pays doit être un choix unique). Il n'y a qu'une question par rôle.
- **Où :** juste après l'import du formulaire (étape Questionnaire), sous la forme d'un écran « Voici ce que j'ai compris » à valider.
- **Ce qu'il remplace :** les règles qui devinent les questions clés à partir des mots du libellé (`cles`, `profils` et `indicateurs` dans `xlsform_source.py`). Ces règles se trompent dès que la formulation change, comme avec le formulaire de l'étude IA.

### Agent 3 — Lecture de la note de cadrage importée

**Rôle.** Lire une note de cadrage Word, et le questionnaire joint s'il y en a un, pour créer l'étude.

- **Entrées :** le texte de la note, et celui du questionnaire Word le cas échéant.
- **Sortie :**
  - la fiche de l'étude : thème, pays, secteurs, cible, taille, calendrier ;
  - le contexte et les objectifs ;
  - les indicateurs et les profils.

  Chaque élément vient avec le passage de la note dont il est tiré.
- **Contrôles :** les pays et les secteurs sont reconnus dans les listes de la plateforme. Tout chiffre de la fiche, taille ou date par exemple, figure bien dans la note : l'agent n'en invente aucun.
- **Où :** création d'une étude, « Importer une note de cadrage ». C'est l'écran de proposition qui existe déjà.
- **Ce qu'il remplace :** la lecture par règles (`analyser_note` et `analyser_questionnaire` dans `importation.py`). Elle reste en secours.

### Agent 4 — Correspondance d'une base importée

**Rôle.** Faire correspondre une base venue d'une autre plateforme, par exemple l'export d'Atmos, au formulaire de l'étude. C'est l'agent qui servira à corriger les collecteurs des réponses Kobo.

- **Entrées :**
  - les colonnes de la base importée et un échantillon de leurs valeurs ;
  - le formulaire de l'étude ;
  - la base déjà présente dans BAROMAKER : identifiants et sources.
- **Sortie :**
  - **Colonne → variable :** à quelle question correspond chaque colonne, et ce qu'on ignore.
  - **Libellés → codes :** pour les colonnes en texte (« Côte d'Ivoire » → `CI`, « Directeur général » → `1`).
  - **L'identifiant de la réponse et la règle de rapprochement** avec la base de BAROMAKER (par exemple, Kobo `K940923093` dans Atmos ↔ `940923093` dans BAROMAKER).
  - **La source de chaque réponse :** Kobo ou QuestionPro.
  - **Les différences réponse par réponse**, d'abord sur le collecteur, puis sur toute autre variable qu'on choisit de vérifier.
- **Ce qu'on voit avant d'appliquer :**
  - combien de réponses sont retrouvées dans les deux bases ;
  - combien changent, et de quoi vers quoi ;
  - lesquelles n'ont pas été retrouvées, d'un côté ou de l'autre.
- **Application :** des corrections d'apurement avec le motif « repris de la base de suivi », annulables. Les réponses brutes ne changent pas.
- **Contrôles :** chaque variable visée existe et chaque code est dans sa liste. Le rapprochement se fait sur l'identifiant, jamais sur une ressemblance.
- **Où :** Collecte (import d'une base) et Apurement (« Comparer avec une autre base »).

### Agent 5 — Aide à l'apurement

**Rôle.** Préparer le travail répétitif de l'apurement.

- **Entrées :**
  - les réponses « Autre, précisez » ;
  - les noms de collecteurs saisis à la main ;
  - les incohérences relevées par les contrôles existants.
- **Sortie :**
  - **Recodages :** chaque « Autre » ramené à une modalité existante quand c'est clairement la même chose (« Commerce de détail » → secteur Commerce), ou laissé en « Autre ».
  - **Regroupements de collecteurs :** les variantes d'un même nom (fautes, ordre prénom et nom).
  - **Pour chaque incohérence**, une explication courte et une correction proposée, ou « à vérifier sur le terrain ».
- **Contrôles :** un recodage vise toujours une modalité de la liste, et un regroupement un collecteur connu.
- **Où :** onglets de l'apurement. Les propositions s'ajoutent à celles des règles actuelles (`autres`, `collecteurs` et `controles` dans `apurement.py`), marquées « proposé par l'agent ».

### Agent 6 — Rédaction des livrables

**Rôle.** Écrire les livrables dans les termes de l'étude plutôt qu'avec des modèles génériques.

- **Livrables :**
  - la note méthodologique ;
  - la formation des enquêteurs (PowerPoint) : consignes par question, pièges à éviter, présentation de l'étude au répondant ;
  - la note de suivi ;
  - le rapport, déjà rédigé par l'IA (`rapport.py`), à aligner sur les mêmes règles.
- **Entrées :**
  - la fiche et la note de cadrage ;
  - le formulaire validé ;
  - pour la note de suivi et le rapport, les chiffres calculés par la plateforme.
- **Sortie :** les textes de chaque section, au format JSON que les modules de livrables savent mettre en page.
- **Contrôles :** tout chiffre cité dans un texte vient des chiffres fournis. L'agent n'en invente aucun, et un chiffre absent devient une formulation qualitative.
- **Où :** le bouton « Générer » de chaque étape. La rédaction par règles reste en secours.

---

## 4. Ce qui existe déjà

- **L'assistant** (bulle de discussion, `llm.discuter`) répond aux questions sur la plateforme et sur l'étude ouverte. Il ne modifie rien. Il reste tel quel.
- **La rédaction IA de la note de cadrage et du rapport** (`cadrage.py`, `rapport.py`). Ces deux usages suivront les règles communes de la section 2.

---

## 5. Ordre de réalisation

| Ordre | Travail | Pourquoi d'abord |
|---|---|---|
| 1 | Retirer la confection du questionnaire | Allège la plateforme, préalable au reste |
| 2 | Agent 4 — Correspondance d'une base | Besoin immédiat : collecteurs Kobo de l'étude IA |
| 3 | Agent 2 — Lecture du formulaire | Fiabilise tout ce qui dépend du questionnaire |
| 4 | Agent 5 — Aide à l'apurement | Gain de temps à chaque vague |
| 5 | Agent 6 — Rédaction des livrables | Qualité des documents remis au client |
| 6 | Agent 3 — Lecture de la note de cadrage | La lecture par règles fonctionne déjà |
| 7 | Agent 1 — Conception du formulaire | Facultatif : Kobo reste l'outil de conception |

Chaque ligne fait l'objet d'un commit distinct, testé sur le PC puis en ligne.

---

## 6. Questions encore ouvertes

- **Clé Anthropic en ligne ?** Si oui, les agents fonctionnent aussi sur la plateforme en ligne. Le coût et la confidentialité sont à valider.
- **Agent 4 :** au-delà du collecteur, quelles variables vérifier par rapport à la base d'Atmos ? Statut validé ou à vérifier, pays, secteur ?
- **Agent 6 :** faut-il garder un modèle de texte fixe pour certaines sections imposées par le client ?
