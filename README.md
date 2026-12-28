# BAROMAKER — automatisation des baromètres (Datatym)

![BAROMAKER](static/logo_baromaker.svg)

De la fiche d'entrée (7 paramètres) au rapport d'analyse : chaque livrable est généré au format Datatym,
modifiable dans l'interface ou dans Word, validé avant de lancer le suivant. Une correction faite en amont
se répercute sur les documents suivants.

## Démarrer

Double-cliquer sur `lancer.bat`, ou :

```
pip install -r requirements.txt
python app.py
```

L'interface s'ouvre sur http://127.0.0.1:8765 (port modifiable avec la variable `PORT`), sur le **tableau de bord**.
La navigation (Tableau de bord, Lancer une étude, Mes études, Paramètres) est dans une colonne à gauche ; sur petit écran, elle repasse en haut.
Le serveur se recharge tout seul quand le code Python est modifié : pas besoin de relancer après une mise à jour.
Si la plateforme tourne déjà, un second lancement ouvre simplement le navigateur sur l'instance existante :
pour prendre en compte une mise à jour du code, fermez d'abord la fenêtre du serveur en cours.

## Les pages

| Page | Rôle |
|---|---|
| **Tableau de bord** (accueil) | Vue d'ensemble sobre, sans animation : études en cours, en collecte et terminées, questionnaires validés ; collectes en cours (réalisés contre objectif, prévu à date, dernière synchronisation, sources en échec) ; avancement de chaque étude étape par étape ; points à traiter (étapes à mettre à jour, source qui ne se synchronise plus, collecte en retard de plus de 20 % sur le prévu) ; 5 dernières actions. Filtre par étude (gardé dans l'adresse : lien direct, bouton Retour) ; chaque ligne et chaque chiffre clé ouvrent l'étude à l'étape concernée |
| **Lancer une étude** | Assistant en 4 temps (sujet, cible, terrain, lancement) avec modèles Datatym, sélection des pays par espace (UEMOA, CEMAC, Guinée, RD Congo) ou pays par pays, saisie libre de tout autre pays, alerte si moins de 30 répondants par pays, aperçu vivant de la note de cadrage, marge d'erreur et nombre d'enquêteurs calculés en direct, séquence de lancement plein écran |
| **Importer une note de cadrage** | Depuis « Lancer une étude » : note Word déjà rédigée, lue par les règles (tableau « Paramètre / Valeur retenue », contexte, objectifs, tableaux de pays, secteurs, fonctions et indicateurs) ; une note rédigée librement, sans titres ni tableaux (brief), est aussi lue : objectifs et exemples d'insights sous leurs intertitres, cible tirée de la question « Je réponds en tant que », questions écrites en paragraphes reprises comme indicateurs ; avec l'agent de cadrage, la fiche est complétée et corrigée ; les pays, la taille et la durée absents du document sont à saisir ; écran de vérification, puis étude créée, note validée et questionnaire généré ; note d'origine conservée dans les livrables. Le questionnaire ne se joint plus ici : le formulaire Kobo (XLSForm) s'importe à l'étape Questionnaire |
| **Mes études** | Portefeuille filtrable, répartition des études par étape, cartes inclinables |
| **Étude** (projet) | Bandeau à la couleur de l'étape, chaîne des 8 étapes, transitions directionnelles, voile animé pendant la génération, tampon « Validé », tableau de bord de collecte animé |
| **Paramètres** | Textes du cabinet et coûts unitaires de référence |

Les animations respectent le réglage système « réduire les animations ».
Thème clair ou sombre : Paramètres › Apparence, ou bouton dans le menu (Auto suit le réglage de Windows) ; les aperçus de documents restent sur fond blanc.

## La chaîne de production

| Étape | Livrables produits |
|---|---|
| 0. Fiche d'entrée | Thème, objectif, cible, zones, secteurs et activités (catalogue formel et informel, ajouts libres, alerte sous 30 répondants ; regroupés par grand domaine dans le rapport), taille, durée, plafond budgétaire (facultatif) ; « Comment va se dérouler l'étude », à présenter au dirigeant : calendrier, trois scénarios (favorable, probable, difficile) avec, facultatifs, le prix payé par questionnaire validé de chaque scénario et la dotation par questionnaire (le prix du scénario probable devient la rémunération du budget de collecte ; les scénarios reprennent aussi la grille et l'organisation du plan de collecte quand il existe), taille de l'échantillon face au coût et à la précision, points de vigilance (dont fêtes pendant la collecte), rendez-vous de décision ; en Word et en PowerPoint |
| 1. Note de cadrage | Note de cadrage (.docx/.pdf) avec la liste des indicateurs et l'estimation préliminaire du coût (fourchette basse, centrale, haute) ; poids de chaque profil de la cible dans l'échantillon (onglet Indicateurs, ex. 70 / 20 / 10 ; repris du tableau « Profil | Par pays | Total » d'une note importée, sinon parts égales), effectifs et marges d'erreur par profil et par profil dans un même pays, poids repris par l'échantillonnage pour les quotas |
| 2. Questionnaire | Formulaire XLSForm conçu dans Kobo importable comme source du questionnaire (au lancement de l'étude avec la note, ou depuis l'onglet Questions) : indicateurs repris de ses questions (une par question à choix ou numérique, avec son code d'origine), profils repris de la question de profil (ou de fonction ; « Autre … » reste hors cible), pays, secteur, fonction, enquêteur, consentement et éligibilité reconnus (le message d'accueil n'est jamais pris pour la question du pays) et utilisés comme dans un questionnaire de la plateforme (suivi par pays, secteur et fonction, croisement, quotas, rapport) ; réponses déjà reçues relues avec les codes du formulaire dès l'import (QuestionPro à partir des rangs gardés, sans nouvelle synchronisation ; Kobo lu directement), consentement et « Autre fonction » ramenés aux codes de la plateforme dans la base de l'étude, collecteurs affichés par leur nom (y compris ceux retirés depuis de la liste du formulaire, retrouvés dans ses versions précédentes) ; noms, codes, listes par pays (choice_filter et colonnes des réponses), conditions, contraintes, calculs, apparences et consignes conservés ; formulaire Kobo rendu identique au script plus les modifications faites dans l'éditeur, avec un nouveau numéro de version à chaque export ; une question supprimée mais utilisée par un calcul du script est maintenue dans le formulaire. Édition libre : sections et questions ajoutées (en fin de section ou juste sous une autre question), dupliquées, renommées, déplacées ou supprimées (identification et clôture fixes), condition d'affichage « Posée si » modifiable pour chaque question (question précédente, « est / n'est pas » ou « contient / ne contient pas », réponses cochées ; plusieurs règles reliées par « ou »), durée estimée en tenant compte des filtres (question filtrée comptée pour moitié, ligne de grille plus courte), « Inclure dans le rapport » pour une question ajoutée, note de cadrage ajustée automatiquement, variables figées dès que de vraies réponses sont reçues ; après le pré-test, version testée archivée avant la première correction, bouton « Corriger » vers la question concernée, « Pré-test concluant » et mention « Questionnaire final » sur la version validée ; onglet Pré-test : entretiens tests (profil, mode, durée), problèmes relevés question par question avec l'action et le statut, grille d'observation (Excel) et rapport de pré-test (Word) ; questions de recontact en clôture (accord, entreprise, téléphone) pour les rappels de contrôle ; un seul questionnaire Word (version enquêteur : questions, consignes, réponses, sauts en clair), dictionnaire des variables, XLSForm Kobo complet (groupes de consentement et d'éligibilité, enquêteur lu dans `liste_enqueteurs.csv`, apparences, exclusivités, indicateurs calculés, champ « préciser » après toute réponse « Autre », y compris en choix unique ; une question dont la liste reste à établir, comme les banques d'un pays, reçoit « Autre (préciser) » pour que le formulaire reste valide), import QuestionPro ; conditions d'affichage entre questions, questions de profil avec exclusion (ex. chiffre d'affaires sous le seuil) Les questions d'identification suivent le public : « votre structure » et « Quelle fonction occupez-vous ? » pour des organisations et des fonctions, « Dans quel pays résidez-vous ? » et « Parmi les profils suivants… » (réponse hors cible « Autre profil ») pour des personnes (usagers, jeunes diplômés…) ; « votre activité » et des tranches d'effectif adaptées pour le secteur informel ; pas de nom d'entreprise au rappel quand on interroge des personnes. |
| 3. Échantillonnage | Note d'échantillonnage et budget de collecte, en un seul document interne (quotas, répartition par enquêteur, calendrier, profil d'enquêteur, puis budget : synthèse, détail par poste, hypothèses), demande de recrutement aux RH (besoin par pays, profil recherché pour l'annonce qu'ils publient, rémunération, calendrier, consignes et exemple de remplissage), documents terrain (guide de l'enquêteur, lettre d'introduction auprès des répondants, ordres de mission et engagements à signer, une page par enquêteur dès que la liste des RH est importée), PowerPoint de formation, `liste_enqueteurs.csv` avec les noms définitifs ; le fichier Excel à renseigner par les RH se télécharge à la demande (bouton « Fichier à envoyer aux RH » de l'onglet Paramètres) Chaque pays reçoit d'abord son total exact (poids des pays), réparti ensuite entre ses profils : 5 000 répondants dans 10 pays donnent 500 par pays, sans écart d'arrondi. Un poids de profil changé au cadrage est repris par l'échantillonnage. Chaque pays reçoit aussi un **objectif de suivi par secteur** (poids des secteurs réglables, sans quota par enquêteur) : le tableau de bord de la collecte et le croisement pays × secteur reprennent ces objectifs. La note de cadrage signale dès le départ un niveau de lecture (pays, profil) sous 30 répondants. |
| 4. Méthodologie | Note méthodologique, assemblée depuis les étapes 1 à 3 : méthode, échantillonnage et précision par pays et par profil, constitution de l'équipe (recrutement par les RH, réserves, rémunération au questionnaire validé), questionnaire (conditions d'affichage, éligibilité), indicateurs, Indice H&C pour une étude IA, outils, déroulement et calendrier, contrôle qualité, pré-test, apurement, traitement et pondération, confidentialité, limites |
| 5. Collecte | Onglet Apurement : recodage des réponses « Autre (préciser) », noms de collecteurs regroupés (un même enquêteur écrit de plusieurs façons après « Autre enquêteur », propositions automatiques : mots dans un autre ordre, nom contenu dans un autre, une lettre d'écart ; le nom retenu sert au tableau de bord et à la paie), doublons possibles (même téléphone, même entreprise et fonction, réponses identiques), contrôles des réponses (valeurs inhabituelles à corriger, mettre en manquant ou confirmer ; réponses hors filtre à retirer ; questions obligatoires vides ; questionnaires renseignés à moins de 80 % ; écarts de structure entre le questionnaire et le formulaire de collecte), sans imputation des valeurs manquantes, corrections et réponses écartées avec leur motif dans un journal (annulables, jamais appliquées aux réponses reçues), base finale figée et datée sur laquelle portent le rapport et la restitution, export Excel (base apurée avec le statut de chaque réponse, journal, recodages). Les rappels de contrôle ne se gèrent pas dans la plateforme (ils se font sur l'outil de suivi de terrain) : les questions de recontact du questionnaire et la part de rappels du budget restent. Lien du formulaire Kobo modifiable sur chaque source : la clé du compte est conservée (une nouvelle source Kobo reprend aussi celle du compte déjà branché), le même formulaire redéployé reste une seule source, un autre formulaire s'ajoute à part sans effacer les réponses reçues. Suivi par statut : questionnaires retenus (complets, pays, secteur et fonction renseignés, comme dans Atmos) dont validés et à vérifier (hors cible, trop rapides : comptés jusqu'à la décision d'apurement), rejetés (pays, secteur ou fonction manquant), partiels QuestionPro à finir (commencés, pays renseigné, hors base) ; places restantes comptées case par case pays × secteur. Tableau de bord alimenté par l'API KoboToolbox, l'API QuestionPro, un fichier CSV/Excel, ou des données de test simulées : avancement cumulé, carte des pays, suivi par pays, par secteur, par profil et par collecteur, quotas, incidents |
| 6. Note de suivi | Mise à jour avec la collecte ; réalisé contre prévu, questionnaires reçus et valides, observations et recommandations rédigées à partir des données (rythme, pays, profils, secteurs, hors cible, durée, collecteurs), incidents, qualité, bilan financier prévu contre réalisé ; état de paiement des enquêteurs (questionnaires validés × tarif, dotation par questionnaire si prévue, forfaits par jour travaillé, moyen et numéro de paiement ; seuls les collecteurs sous contrat sont payés : ceux du plan par défaut, ceux connus par le nom saisi dans l'outil cochés « sous contrat » dans l'onglet Bilan financier) |
| 7. Rapport d'analyse | Indicateurs calculés, graphiques, lecture par profil et par zone, messages clés ; tous les types d'indicateurs, y compris les valeurs numériques (effectif, durée, montant : médiane, moyenne, moitié centrale, écarts entre groupes) |
| 8. Clôture | Onglet Restitution : présentation PowerPoint des résultats et infographie (1080 × 1350), tirées du rapport d'analyse (mention « résultats provisoires » tant que la collecte est en cours) ; onglet Archive : bilan des étapes, historique complet ; bouton BOUCLER : une archive ZIP (livrables et supports de restitution, versions validées, base des soumissions, pilotage : déroulement, fiche des rappels et rapport de pré-test, historique) à télécharger |

Les documents gardent la charte bleue Datatym. Plans : note de cadrage en 12 parties (contexte, objectifs, périmètre et
cible, principes méthodologiques, indicateurs et questionnaire, livrables, gouvernance, planning, budget, cadre éthique et légal,
risques et parades, décisions à prendre) ; note méthodologique en 10 parties (population, plan d'échantillonnage, collecte,
précision, pondération, indicateurs, contrôle qualité, traitement et usage de l'IA, protection des données, limites).
**Rédaction › Reprendre les sections d'une note Word** (cadrage, méthodologie) : les parties de même intitulé d'une note
fournie remplacent le texte par défaut, les tableaux calculés (budget, quotas, indicateurs) restant joints ; à l'import
d'une note de cadrage, ses sections sont reprises d'office. Une étude importée garde ses indicateurs, son contexte et ses
objectifs quand la fiche change.

Chaque étape propose : **Aperçu** (rendu fidèle du document), **Paramètres** (indicateurs, questions, quotas…),
**Rédaction** (édition libre des sections rédigées), téléchargement Word et export PDF (via Microsoft Word sur le PC ; mis en page en Python en ligne ou sans Word).

Règles de propagation :
- Valider une étape archive ses fichiers dans `projets/<baromètre>/versions/<étape>_v<N>/`.
- Rouvrir une étape (ou modifier la fiche) marque les étapes suivantes « à mettre à jour ».
- Les sections rédigées à la main sont conservées lors des mises à jour ; les sections calculées
  (tableaux d'indicateurs, quotas, résultats) sont toujours reconstruites à partir des paramètres.
- Un indicateur désactivé dans le cadrage disparaît du questionnaire et du dictionnaire.

## Le coût d'une étude

Le coût de revient est construit poste par poste (quantité tirée du plan × coût unitaire), en trois temps :

| Moment | Ce qui est produit |
|---|---|
| Note de cadrage | Fourchette basse, centrale, haute calculée à partir de la fiche ; figée à la génération, c'est la référence annoncée |
| Échantillonnage | Budget de collecte détaillé, dans la note d'échantillonnage (document interne), à partir des quotas, enquêteurs, superviseurs, jours et zones ; coûts unitaires et hypothèses modifiables dans l'onglet Paramètres ; chaque poste peut être décoché (exclu du budget) et des postes forfaitaires peuvent être ajoutés ; par défaut, formation en ligne (Teams, sans salle ni per diem) et supervision à distance par Datatym (sans superviseur payé), le présentiel et les superviseurs terrain restant des options |
| Note de suivi | Pendant la collecte : engagé estimé à date poste par poste (questionnaires validés × tarif, jours travaillés × forfaits, postes déjà engagés), reste disponible et projection en fin de collecte au rythme actuel, à ajuster puisque les enquêteurs sont payés à la fin ; puis dépenses réelles saisies dans l'onglet « Bilan financier » ; écarts par poste, coût réel par questionnaire validé, coût des questionnaires écartés |

Le plafond budgétaire de la fiche ne sert qu'à vérifier que l'estimation reste dans l'enveloppe. La note
d'échantillonnage contient le budget : elle reste interne. Aucun montant ne figure dans la formation ni dans les documents terrain.
Les coûts unitaires livrés sont indicatifs : à remplacer par les tarifs de Datatym dans **Paramètres**.

## Recruter les enquêteurs

1. Étape **Échantillonnage** : envoyer aux RH la demande de recrutement (elle contient le profil recherché pour l'annonce) et le fichier Excel
   (bouton « Fichier à envoyer aux RH » de l'onglet Paramètres).
2. Les RH renvoient le fichier avec une ligne par enquêteur retenu : Nom, Prénom, Pays de résidence, Ville,
   Téléphone (avec l'indicatif du pays, saisi `'+221…` pour qu'Excel garde le « + »), Mail, Rôle (Titulaire ou Réserve), Moyen de paiement (Orange Money, Wave, MTN MoMo…) et numéro de paiement s'il diffère du téléphone.
   Les réserves (15 % des enquêteurs par défaut) sont formées avec l'équipe, n'ont pas de quotas et figurent dans
   `liste_enqueteurs.csv` (catégorie `reserve`) : un remplacement se fait sans redéployer le formulaire.
3. « Importer la liste des RH » : la plateforme contrôle le fichier (pays hors de l'étude, mails invalides,
   doublons, nombre d'enquêteurs par pays comparé au besoin, indicatif ajouté s'il manque), puis, à l'enregistrement,
   attribue les identifiants pays par pays (ENQ, code du pays et numéro d'ordre : ENQML01, ENQCI01, ENQSN01…) et met à jour quotas, calendrier, formation et `liste_enqueteurs.csv`.

Le site de dépôt des candidatures et l'adresse de retour de la liste se règlent dans **Paramètres**. En fin de collecte,
**Note de suivi › Bilan financier** donne l'état de paiement des enquêteurs en Excel.

## Déployer le formulaire sur KoboToolbox

1. Importer le fichier `…_XLSForm_Kobo_vN.xlsx` comme nouveau projet.
2. Dans **Paramètres › Médias**, joindre `liste_enqueteurs.csv` (nom à conserver tel quel), produit à l'étape
   **Échantillonnage** une fois la liste des RH importée (l'étape Questionnaire n'en produit pas) : il alimente la
   question « Enquêteur » et les champs calculés nom, superviseur et catégorie.
3. Déployer. Le fichier a été contrôlé avec `pyxform`, le convertisseur utilisé par KoboToolbox.

## Plusieurs sources pour une même enquête

Une enquête peut être collectée sur plusieurs plateformes ou plusieurs comptes (comptes individuels) : dans la fiche, les
**plateformes de collecte** se cochent (KoboToolbox, QuestionPro, ou les deux : les deux formulaires sont alors produits).
Dans **Collecte › Données**, chaque formulaire Kobo, enquête QuestionPro ou fichier est une **source**, avec son nom, son
nombre de réponses, sa dernière synchronisation et sa propre clé (mémorisée sur le poste, jamais affichée). La base de
l'étude est la somme des sources, avec une colonne « _source » ; les réponses de la première source gardent leur
identifiant, celles des suivantes reçoivent un préfixe (K2-, Q3-…) pour qu'aucun identifiant ne se répète. La
resynchronisation automatique passe sur chaque source ; une source en erreur n'empêche pas les autres. Le tableau de bord
détaille les réponses par source, comme la **note de suivi** (tableau « Réalisation par source de collecte » : reçus,
valides, écartés, part des valides) ; le **rapport d'analyse** présente les résultats sans distinguer les sources.
Un formulaire Kobo construit hors de la plateforme (réponses numérotées 1, 2, 3… au lieu des codes de la plateforme)
est converti par les libellés, comme QuestionPro : pays, profils, réponses, consentement, enquêteurs et durées sont
retrouvés, et ses réponses alimentent aussi l'Indice H&C. L'Indice H&C réunit les réponses de toutes les sources. Une source se
renomme ou se retire (ses réponses sortent alors de la base). Une étude d'avant les sources multiples est reprise telle
quelle : sa source unique devient la première de la liste.

## Synchroniser la collecte avec KoboToolbox

Onglet **Collecte › Données**, carte KoboToolbox : coller le **lien de saisie** du formulaire
(`https://ee.kobotoolbox.org/x/…`), l'adresse du projet ou son identifiant (asset UID), et le **jeton API**
(Kobo : menu du compte › Paramètres du compte › Sécurité › Clé API ; non conservé). La plateforme retrouve
le projet correspondant au lien, puis récupère les soumissions.

## Synchroniser la collecte avec QuestionPro

Onglet **Collecte › Données** : identifiant de l'enquête (survey ID), centre de données (`com`, `eu`, `ca`…)
et clé API QuestionPro (non conservée). Seules les réponses complétées sont importées.

- Les questions sont reconnues par leur code (a2, b1…) s'il est renseigné dans QuestionPro, sinon par le
  numéro « A2. » placé en tête de chaque question par le fichier d'import généré à l'étape Questionnaire.
- Les libellés des réponses sont retraduits en codes (1, 2, 99…) ; les réponses « Autre » sont conservées.
- Pour le suivi par enquêteur, chaque enquêteur partage le lien de l'enquête avec `?custom1=` suivi de son identifiant (`ENQML01`…, ou `enq1`… tant que la liste des RH n'est pas importée)

## Ce qui est modifiable

Tout livrable reste modifiable : dans l'interface (onglets **Paramètres** et **Rédaction** de chaque étape) ou dans Word
après téléchargement. Une étape validée se rouvre à tout moment ; les étapes suivantes passent alors « à mettre à jour ».
Seules exceptions : les sections d'identification et de clôture du questionnaire sont fixes, les noms de variables sont
figés dès que de vraies réponses sont reçues, la base finale apurée est figée et datée (on la défige pour reprendre l'apurement, puis on la refige),
et les réponses reçues ne sont jamais modifiées (les corrections vont dans le journal d'apurement, annulables).
Une modification faite dans Word n'est pas réimportée dans la plateforme : régénérer le document la remplace ; pour qu'elle dure,
la faire dans l'onglet **Rédaction** (les sections rédigées à la main sont conservées lors des mises à jour).
Il n'y a pas de comptes ni de droits par utilisateur : la plateforme tourne sur le poste, toute personne qui l'ouvre peut tout modifier.

## Limites actuelles

Pas encore dans BAROMAKER : comparaison automatique avec l'édition précédente d'un baromètre, pondération (redressement)
des résultats, tests de significativité entre groupes, analyse des réponses ouvertes (hors recodage des « Autre »),
base anonymisée à remettre au client, traduction des documents. Les valeurs manquantes ne sont jamais imputées.
L'assistant propose mais ne modifie rien lui-même.

## Assistant et rédaction assistée par Claude

La rédaction s'appuie sur des règles et une banque d'indicateurs (climat des affaires, numérique/IA,
emploi/talents, générique) : aucune clé API n'est nécessaire. La rédaction assistée par Claude (clé API
Anthropic) se règle dans Paramètres ; elle reste inactive tant qu'aucune clé n'est saisie et que la case « Activer la rédaction assistée par l'IA » n'est pas cochée (la case s'enregistre dès qu'on la coche ; « Tester la connexion » ne vérifie que la clé et rappelle de cocher la case).
Le bouton ✨ en bas à droite ouvre l'**Assistant BAROMAKER** sur toutes les pages : discussion avec Claude, qui
connaît l'écran ouvert (fiche, étapes et questionnaire de l'étude) et propose des suggestions adaptées à la page ;
sans clé, il répond qu'il n'est pas branché et l'en-tête du panneau affiche « Non branché » avec un lien vers Paramètres ; il passe à « branché » dès l'activation, sans recharger la page. En cas d'échec, le message donne la cause renvoyée par Claude (clé refusée, crédit épuisé, surcharge). Claude propose des indicateurs et des textes adaptés au thème, et rédige les messages clés du rapport.

## Agents

Quatre agents adaptent les fichiers et les paramètres aux concepts de l'étude, selon les règles du sondage par quotas
(non probabiliste) : norme ISO 20252, code ICC/ESOMAR, recommandations AAPOR et ESOMAR/WAPOR. Ils utilisent la clé
Anthropic des Paramètres, où ils sont présentés (carte « Agents »). Chaque agent propose ; la plateforme vérifie sa
proposition (champs connus, mêmes codes de réponses, modalités et collecteurs existants) ; le chargé d'études choisit
ce qu'il reprend, et tout reste modifiable.

| Agent | Où | Ce qu'il fait |
|---|---|---|
| Cadrage | Lancer une étude › Importer une note de cadrage | Remplit la fiche (thème, objectif, cible, pays, secteurs, taille, durée, commanditaire) en distinguant ce qu'il a **lu dans la note** de ce qu'il **propose**, complète contexte et objectifs, signale les points d'attention. |
| Échantillonnage | Échantillonnage › Paramètres › « Proposer un plan » | Propose les poids des pays et des profils, le rendement et les réserves (au moins 30 répondants par niveau de lecture, redressement des résultats d'ensemble) ; montre les quotas, les enquêteurs et le budget avant et après. Les paramètres repris s'enregistrent comme une saisie. |
| Questionnaire | Questionnaire › Questions › « Faire relire » | Propose question par question une formulation plus neutre et plus claire, des libellés de réponses équilibrés et des consignes, avec le motif ; codes et variables inchangés. On coche les questions à reprendre, puis on enregistre. |
| Apurement | Collecte › Apurement › « Proposer » | Nettoie la base à partir des contrôles de la plateforme : recodage des « Autre (préciser) » quand le sens est sans ambiguïté, regroupement des écritures d'un même collecteur, doublons à écarter (la réponse la plus complète est gardée), questionnaires inexploitables, valeurs inhabituelles ou incohérentes à vider, corriger (seulement si la bonne valeur est certaine, jamais d'estimation) ou confirmer ; les propositions cochées sont appliquées, inscrites au journal et annulables (les réponses à écarter ne sont pas cochées d'office). |

Chaque passage d'agent est inscrit au **journal de l'étude** : agent de cadrage utilisé ou non à la création (et pourquoi), proposition faite, ce qui a été repris, panne éventuelle avec sa cause.

Sans clé, les boutons des agents n'apparaissent pas et la plateforme fonctionne avec ses règles. Le cahier des charges
des agents est dans [docs/agents.md](docs/agents.md).

## Organisation du code

```
app.py                 serveur web (API + interface)
datatym/
  config.py            chemins, couleurs, paramètres locaux
  charte.py            charte Word : Times New Roman 12, interligne 1,5, justifié, logos Datatym et Agiltym
  banque.py            types d'indicateurs, questions, modalités, modes de calcul
  moteur.py            génération, validation, propagation, versions, export PDF
  pdf.py               PDF sans Word (fpdf2) : même contenu que le Word, charte Datatym
  budget.py            coût de revient : fourchette du cadrage, budget de collecte, bilan financier
  deroulement.py       déroulement de l'étude présenté au dirigeant (calendrier, scénarios, vigilance), Word et PowerPoint
  equipe.py            liste des enquêteurs des RH : fichier à renseigner, lecture, contrôles, identifiants
  paiement.py          état de paiement des enquêteurs en fin de collecte
  apurement.py         apurement : corrections tracées, recodage des « Autre », doublons, base finale figée
  pretest.py           pré-test du questionnaire : entretiens tests, problèmes relevés, grille et rapport
  terrain.py           documents terrain : guide de l'enquêteur, lettre d'introduction, ordres de mission
  restitution.py       supports de restitution : PowerPoint et infographie
  indice_hc.py         Indice H&C de Maturité IA : barème validé, 5 piliers, 5 niveaux, score par entreprise
  formulaires.py       dictionnaire, XLSForm, import QuestionPro
  xlsform_source.py    lecture d'un XLSForm Kobo fourni (questions, listes, clés, indicateurs) et rendu fidèle avec les modifications
  formation.py         PowerPoint de formation des enquêteurs
  llm.py               appel à Claude (facultatif)
  agents.py            agents de cadrage, d'échantillonnage, du questionnaire et d'apurement (propositions vérifiées)
  etapes/              une logique par livrable (cadrage … rapport)
static/                interface sans dépendance
  app.css, pages.css   styles communs et identité de chaque page
  app.js               cœur : API, projet, éditeurs, tableau de bord
  js/anim.js           apparitions, compteurs, parallaxe, inclinaison 3D, éclats
  js/etude.js          assistant « Lancer une étude »
projets/               un dossier par baromètre : projet.json, livrables, versions, données, graphiques
../Etudes/             à côté du dépôt, hors Git (confidentiel) : un dossier par étude pour les fichiers d'entrée
                       (note de cadrage, XLSForm Kobo, exports Atmos), _Sauvegardes, _Archives (études retirées), _Captures
  test_barometre/      copie de travail d'un script d'étude
```

## Points à confirmer avec le cabinet

- Format d'import QuestionPro : le fichier texte suit la convention « une question par paragraphe,
  une réponse par ligne » ; à vérifier sur le compte QuestionPro de Datatym.
- Modèles : les mises en page reprennent la structure des exemplaires fournis (note de cadrage,
  questionnaire, rapport Gen Z, formation). Les exemplaires de note d'échantillonnage, méthodologique
  et de suivi n'ayant pas été fournis, leur structure est une proposition.
- Règle de nommage `Barometre_Theme_Document_vN` : proposition de la feuille de route, à confirmer.

## Mise en ligne (Vercel + Neon)

BAROMAKER tourne aussi en ligne, sur Vercel, avec ses données dans une base Neon (PostgreSQL). En local, rien ne change.

- **Accès** : un mot de passe partagé par l'équipe, défini dans la variable Vercel `BAROMAKER_MOT_DE_PASSE`. Changer ce mot de passe déconnecte tout le monde. Déconnexion : `/deconnexion`.
- **Données** : le code de Vercel est en lecture seule. Les fichiers des études sont gardés dans la table `fichiers` de Neon et recopiés dans `/tmp` le temps de chaque requête (`datatym/nuage.py`). La base est lue dans `DATABASE_URL` (ou `POSTGRES_URL`), posée par l'intégration Neon de Vercel.
- **Envoi des études du PC** : `python -m datatym.nuage envoyer`, avec l'adresse de la base dans `.env.neon` (`DATABASE_URL=…`, fichier exclu de Git). Seule la fiche de chaque étude (`projet.json`) et les paramètres partent ; les réponses reviennent par la synchronisation Kobo / QuestionPro, les documents se régénèrent.
- **Téléchargements en ligne** : un livrable absent est reproduit au téléchargement. Le **PDF** est un vrai fichier téléchargé, mis en page en Python (fpdf2) à partir du même contenu que le Word : couverture, sommaire, tableaux, graphiques, logos ; les documents terrain sont repris depuis leur Word (sans les images). Sur le PC, l'export par Word reste plus fidèle et sert en priorité. Comme dans Atmos, l'**archive ZIP** de la clôture est assemblée par le navigateur (le navigateur télécharge les fichiers un à un et les rassemble, ce qui contourne la limite de 4,5 Mo ; un fichier introuvable est listé dans `Fichiers_manquants.txt`).
- **Limites en ligne** : fichiers envoyés ou téléchargés un par un de 4,5 Mo au plus, opérations de 5 minutes au plus (plan Hobby).
