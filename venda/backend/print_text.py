"""Wording and number format of printed documents, in English and French.

The browser sends the language it is set to with every request (X-Lang), so a
document is printed in the language in use at that moment.
"""

# Under the thank-you message of receipts until the shop changes it in Settings.
DEFAULT_FOOTER = (
    "Goods sold are neither exchanged nor returnable.\n"
    "Les marchandises vendues ne sont ni échangées ni reprises."
)

TEXT = {
    "en": {
        "store": "General Store", "id_number": "Unique ID No.",
        "invoice": "Invoice No.", "date": "Date", "cashier": "Cashier", "payment": "Payment",
        "total": "TOTAL", "thanks": "THANK YOU!", "bulk": "BULK", "item": "Item", "none": "N/A",
        "test_title": "PRINTER TEST", "printer": "Printer", "default": "Default", "user": "User",
        "test_item": "Sample item", "test_footer": "If you can read this, the printer works.",
        "system_log": "System Activity Log Report", "user_log": "User Activity Report",
        "all_users": "All users", "range": "Time range", "generated": "Generated",
        "total_activities": "Total activities", "datetime": "Date/Time", "action": "Action", "details": "Details",
        "all_time": "All time", "last_hour": "Last 1 hour", "last_hours": "Last {n} hours",
        "last_week": "Last 1 week", "last_month": "Last 1 month", "last_year": "Last 1 year",
    },
    "fr": {
        "store": "Magasin Général", "id_number": "N° d'identifiant unique",
        "invoice": "Facture N°", "date": "Date", "cashier": "Caissier", "payment": "Paiement",
        "total": "TOTAL", "thanks": "MERCI !", "bulk": "GROS", "item": "Article", "none": "N/D",
        "test_title": "TEST D'IMPRESSION", "printer": "Imprimante", "default": "Par défaut", "user": "Utilisateur",
        "test_item": "Article d'exemple", "test_footer": "Si vous pouvez lire ceci, l'imprimante fonctionne.",
        "system_log": "Rapport du journal d'activité du système", "user_log": "Rapport d'activité de l'utilisateur",
        "all_users": "Tous les utilisateurs", "range": "Période", "generated": "Généré le",
        "total_activities": "Nombre d'activités", "datetime": "Date/Heure", "action": "Action", "details": "Détails",
        "all_time": "Toute la période", "last_hour": "Dernière heure", "last_hours": "Dernières {n} heures",
        "last_week": "Dernière semaine", "last_month": "Dernier mois", "last_year": "Dernière année",
    },
}

# Stored values, always in English in the database.
PAYMENTS_FR = {
    "Cash": "Espèces", "Card": "Carte", "Refund": "Remboursement", "Store Credit": "Crédit en magasin",
    "Store Credit Cancelled": "Crédit en magasin annulé", "Sales Credit": "Crédit de vente", "Layaway": "Mise de côté",
}
ROLES = {
    "en": {"admin": "Administrator", "manager1": "Manager 1", "manager2": "Manager 2", "cashier": "Cashier"},
    "fr": {"admin": "Administrateur", "manager1": "Responsable 1", "manager2": "Responsable 2", "cashier": "Caissier"},
}
ACTIONS_FR = {
    "ADJUST_STOCK": "Ajustement de stock", "BACKUP_DB": "Sauvegarde de la base",
    "BORROW_CARD_CREATE": "Carte de prêt créée", "BORROW_CARD_EXTEND": "Carte de prêt prolongée",
    "BULK_UPDATE_PROFIT": "Bénéfices mis à jour", "CANCEL_CREDIT": "Crédit magasin annulé",
    "CHANGE_PASSWORD": "Mot de passe modifié", "CLAIM_CREDIT": "Crédit magasin utilisé",
    "CREATE_FINANCIAL_ENTRY": "Écriture financière créée", "CREATE_PAYMENT_GATEWAY": "Moyen de paiement créé",
    "CREATE_MOMO_QR_PAYMENT": "Paiement MoMo par QR",
    "CREATE_PRODUCT": "Produit créé", "CREATE_REFUND": "Remboursement", "CREATE_SALE": "Vente",
    "CREATE_USER": "Utilisateur créé", "DELETE_FINANCIAL_ENTRY": "Écriture supprimée",
    "DELETE_PAYMENT_GATEWAY": "Moyen de paiement supprimé", "DELETE_PRODUCT": "Produit supprimé",
    "DELETE_USER": "Utilisateur supprimé", "ID_CHECK_OVERRIDE": "Contrôle d'identité forcé",
    "IMPORT_DB": "Base importée", "IMPORT_PRODUCTS": "Produits importés", "IMPORT_SALES": "Ventes importées",
    "INITIATE_MOMO_PAYMENT": "Paiement MoMo lancé", "LENDING_ACCOUNT_CREATE": "Compte de prêt créé",
    "LENDING_ACCOUNT_UPDATE": "Compte de prêt modifié", "LENDING_ACCOUNT_DELETE": "Compte de prêt supprimé",
    "LOGIN": "Connexion", "LOGIN_FAILED": "Connexion échouée", "LOGOUT": "Déconnexion",
    "PAYMENT_WEBHOOK": "Notification de paiement", "RESET_DB": "Base réinitialisée",
    "RESET_PASSWORD": "Mot de passe réinitialisé", "RESET_PRODUCTS": "Produits réinitialisés",
    "RESET_SALES": "Ventes réinitialisées", "RETRY_MOMO_PAYMENT": "Paiement MoMo relancé", "SALE": "Vente",
    "STOCK_ADJUST": "Ajustement de stock", "TOGGLE_PAYMENT_GATEWAY": "Paiement activé/désactivé",
    "UPDATE_PAYMENT_GATEWAY": "Moyen de paiement modifié", "UPDATE_PRODUCT": "Produit mis à jour",
    "UPDATE_PROFILE": "Profil mis à jour", "UPDATE_SETTINGS": "Paramètres mis à jour",
    "UPDATE_USER": "Utilisateur mis à jour",
}


def request_language(request) -> str:
    return "fr" if request.headers.get("X-Lang", "").lower().startswith("fr") else "en"


def money(amount: float, lang: str) -> str:
    text = f"{amount:,.2f}"
    return text.replace(",", " ").replace(".", ",") if lang == "fr" else text


def date_time(value, lang: str) -> str:
    return value.strftime("%d/%m/%Y %H:%M" if lang == "fr" else "%Y-%m-%d %H:%M")


def payment(method: str, lang: str) -> str:
    return PAYMENTS_FR.get(method, method) if lang == "fr" else method


def action(code: str, lang: str) -> str:
    return ACTIONS_FR.get(code, code) if lang == "fr" else code


def time_range(hours: int, lang: str) -> str:
    t = TEXT[lang]
    if hours <= 0:
        return t["all_time"]
    named = {1: "last_hour", 168: "last_week", 720: "last_month", 8760: "last_year"}
    return t[named[hours]] if hours in named else t["last_hours"].format(n=hours)


def identity_lines(description: str, id_number: str, lang: str) -> list[str]:
    """What goes directly under the shop name."""
    return [v for v in (description, f"{TEXT[lang]['id_number']}: {id_number}" if id_number else "") if v]


def latin1(text) -> str:
    """Text for the PDF's built-in font, which raises an error on other characters."""
    text = str(text)
    for old, new in {"\u2019": "'", "\u2018": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-",
                     "\u2026": "...", "\u0153": "oe", "\u0152": "OE", "\u20ac": "EUR", "\u2192": "->",
                     "\u202f": " "}.items():
        text = text.replace(old, new)
    return text.encode("latin-1", "replace").decode("latin-1")
