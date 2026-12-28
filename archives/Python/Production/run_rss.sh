#!/bin/bash

source env/bin/activate
# Exécuter le script Python
python3 /home/u734-lswqfqzj1ja6/www/newsflix.fr/public_html/rss.py

deactivate
# Vérifier si le script Python s'est exécuté avec succès
if [ $? -eq 0 ]; then
    echo "OK"
else
    echo "Le script Python a échoué"
fi
