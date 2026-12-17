// Originaalsed eestikeelsed küsimused mängule "MuldVillak".
// Iga vihje: [vihje, vastus, alternatiivsed vastused]
const BOARDS = [
{categories:[
{name:"Eesti",clues:[
["Eesti pealinn on see linn","Tallinn"],
["Eesti suurim saar on see saar","Saaremaa"],
["Eesti rahvuslind on see pääsuke","suitsupääsuke"],
["Eesti kõrgeim tipp on see mägi Võrumaal","Suur Munamägi"],
["1918. aastal loeti iseseisvusmanifest esimest korda ette selles linnas","Pärnu"]]},
{name:"Ajalugu",clues:[
["Püramiidid Giza platool ehitati selle jõe lähedale","Niilus"],
["Teine maailmasõda lõppes Euroopas sellel aastal","1945"],
["Esimene inimene, kes astus Kuu pinnale, oli tema","Neil Armstrong",["Armstrong"]],
["Berliini müür langes sellel aastal","1989"],
["Prantsuse revolutsioon algas sellel aastal","1789"]]},
{name:"Geograafia",clues:[
["Maailma suurim ookean on see ookean","Vaikne ookean",["Vaikne"]],
["Sahara kõrb asub sellel mandril","Aafrika"],
["Jaapani pealinn on see linn","Tokyo",["Tokio"]],
["Austraalia pealinn ei ole Sydney, vaid see linn","Canberra"],
["Reykjavik on selle saareriigi pealinn","Island"]]},
{name:"Sport",clues:[
["Jalgpallis on ühel meeskonnal väljakul korraga nii mitu mängijat","11",["üksteist"]],
["Olümpialipul on nii mitu rõngast","5",["viis"]],
["Maratonijooks on ligikaudu nii mitu kilomeetrit pikk","42",["42,195","42.195"]],
["Dartsis 501 mängus tuleb viimane vise tabada sellesse sektorisse","topelt",["double","topeltsektor"]],
["Esimesed kaasaegsed olümpiamängud peeti 1896. aastal selles linnas","Ateena"]]},
{name:"Teadus",clues:[
["Keemiline valem H2O tähistab seda ainet","vesi"],
["Punaseks planeediks nimetatakse seda planeeti","Marss"],
["See jõud tõmbab esemeid Maa poole","gravitatsioon",["raskusjõud"]],
["Inimese suurim organ on see","nahk"],
["Keemiline sümbol Au tähistab seda metalli","kuld"]]}],
final:{category:"Eesti",clue:"See Eesti linn oli 2011. aastal Euroopa kultuuripealinn",answer:"Tallinn"}},
{categories:[
{name:"Muusika",clues:[
["Sellel pillil on tavaliselt 88 klahvi","klaver"],
["Eesti hümni viisi kirjutas see Soome helilooja","Fredrik Pacius",["Pacius"]],
["Ansambel The Beatles pärines sellest Inglismaa linnast","Liverpool"],
["Viiulil on nii mitu keelt","4",["neli"]],
["Helilooja Arvo Pärt lõi selle muusikastiili","tintinnabuli"]]},
{name:"Film",clues:[
["Film „Kevade“ põhineb selle kirjaniku teosel","Oskar Luts",["Luts"]],
["Harry Potteri raamatute autor on tema","J. K. Rowling",["Rowling","Joanne Rowling"]],
["Oscari auhinnad antakse välja selles USA linnas","Los Angeles",["Hollywood"]],
["Filmis „Viimne reliikvia“ on peategelase nimi see","Gabriel"],
["Disney esimene täispikk animafilm rääkis sellest printsessist","Lumivalgeke"]]},
{name:"Toit",clues:[
["Sushi pärineb sellest riigist","Jaapan"],
["Guacamole põhikoostisosa on see puuvili","avokaado"],
["Kartulist ja tangudest keedetud Mulgimaa toit on see","mulgipuder"],
["Karri kollase värvi annab peamiselt see vürts","kurkum"],
["Šampanja pärineb selle riigi samanimelisest piirkonnast","Prantsusmaa"]]},
{name:"Keel",clues:[
["Inglise keeles tähendab „thank you“ seda","tänan",["aitäh"]],
["Eesti tähestiku viimane täht on see","ž",["zhe"]],
["Soome keeles tähendab „kiitos“ seda","tänan",["aitäh"]],
["Ladina keeles tähendab „aqua“ seda","vesi"],
["Emakeelena räägib maailmas kõige rohkem inimesi seda keelt","mandariini hiina keel",["hiina keel","mandariin"]]]},
{name:"Loodus",clues:[
["Mesilased toodavad seda magusat ainet","mesi",["mett"]],
["Maailma suurim maismaaloom on see elevant","Aafrika elevant",["elevant"]],
["Tõrud kasvavad selle puu otsas","tamm"],
["See lennuvõimetu lind elab Antarktikas ja ujub hästi","pingviin"],
["Fotosünteesi käigus eraldavad taimed õhku seda gaasi","hapnik"]]}],
final:{category:"Muusika",clue:"See Eesti helilooja kirjutas laulu „Mu isamaa on minu arm“",answer:"Gustav Ernesaks",alts:["Ernesaks"]}},
{categories:[
{name:"Tallinn",clues:[
["Toompeal asuv torn, kus lehvib Eesti lipp, on see","Pikk Hermann"],
["Raekoja platsi ääres asuv vana apteek kannab seda nime","Raeapteek"],
["Tallinnast Helsingisse sõites ületatakse see laht","Soome laht"],
["Tallinna teletorn on ligikaudu nii mitu meetrit kõrge","314"],
["Tallinnat mainiti kirjalikult esimest korda umbes sellel aastal","1154"]]},
{name:"Maailm",clues:[
["Eiffeli torn asub selles linnas","Pariis"],
["Suur müür, mis on tuhandeid kilomeetreid pikk, asub selles riigis","Hiina"],
["Kanada pealinn on see linn","Ottawa"],
["Maailma väikseim riik on see","Vatikan"],
["Uus-Meremaa põlisrahvas on see rahvas","maoorid",["maoori"]]]},
{name:"Kirjandus",clues:[
["Romaanisarja „Tõde ja õigus“ autor on tema","Anton Hansen Tammsaare",["Tammsaare"]],
["Eepose „Kalevipoeg“ koostas see mees","Friedrich Reinhold Kreutzwald",["Kreutzwald"]],
["Sherlock Holmesi lood kirjutas tema","Arthur Conan Doyle",["Conan Doyle","Doyle"]],
["Näidendi „Hamlet“ autor on tema","William Shakespeare",["Shakespeare"]],
["Romaani „Sõda ja rahu“ autor on tema","Lev Tolstoi",["Tolstoi"]]]},
{name:"Tehnika",clues:[
["Arvuti „ajuks“ nimetatakse seda osa","protsessor",["CPU","keskprotsessor"]],
["Lühend WWW tähendab seda","World Wide Web"],
["Esimene iPhone tuli müügile sellel aastal","2007"],
["See programmeerimiskeel kannab mao nime","Python"],
["Ühes baidis on nii mitu bitti","8",["kaheksa"]]]},
{name:"Mängud",clues:[
["Malend, mis liigub L-kujuliselt, on see","ratsu"],
["Dartsilaua keskpunkt ehk bullseye annab nii mitu punkti","50",["viiskümmend"]],
["Pokkeri tugevam käsi on see mastirida","kuninglik mastirida",["royal flush"]],
["Males saab ettur vastase viimasele reale jõudes selleks nupuks muutuda, tavaliselt valitakse see","lipp",["kuninganna"]],
["Snookeris annab must pall nii mitu punkti","7",["seitse"]]]}],
final:{category:"Tallinn",clue:"Tallinna vanalinna ümbritsev keskaegne kaitseehitis on see müür",answer:"linnamüür"}},
{categories:[
{name:"Eesti linnad",clues:[
["Eesti vanim ülikool asub selles linnas","Tartu"],
["Eesti suvepealinnaks nimetatakse seda linna","Pärnu"],
["Narva jõe teisel kaldal asub see riik","Venemaa"],
["Rakvere linnuse juures seisab selle looma suur kuju","tarvas"],
["Valge Daami legend on seotud selle linnaga","Haapsalu"]]},
{name:"Euroopa",clues:[
["Hispaania pealinn on see linn","Madrid"],
["Vahemere suurim saar kuulub Itaaliale ja kannab seda nime","Sitsiilia"],
["Doonau jõgi suubub sellesse merre","Must meri"],
["Beneluxi riikidest väikseim on see","Luksemburg"],
["Taani ja Rootsi ühendab see väina kohal kulgev sild","Öresundi sild",["Öresund"]]]},
{name:"Olümpia",clues:[
["Suveolümpiamängud toimuvad iga nii mitme aasta tagant","4",["neli"]],
["Kolmanda koha eest antakse see medal","pronksmedal",["pronks"]],
["Eesti esimene olümpiavõitja Alfred Neuland võitis kulla sellel spordialal","tõstmine"],
["Kristina Šmigun võitis olümpiakullad sellel alal","murdmaasuusatamine",["suusatamine"]],
["Tokyo olümpial võitis Eesti naiskond kulla selle vehklemisrelvaga","epee"]]},
{name:"Kunst",clues:[
["Maali „Mona Lisa“ autor on tema","Leonardo da Vinci",["da Vinci","Leonardo"]],
["Eesti maalikunstnik, kelle maastikke iseloomustavad erksad värvid, on tema","Konrad Mägi"],
["Sinise ja kollase segamisel saadakse see värv","roheline"],
["Skulptor, kes lõi Russalka mälestusmärgi, on tema","Amandus Adamson",["Adamson"]],
["Prantsuse impressionist, kes maalis vesiroose, on tema","Claude Monet",["Monet"]]]},
{name:"Inimkeha",clues:[
["See organ pumpab verd läbi keha","süda"],
["Täiskasvanud inimesel on ligikaudu nii mitu luud","206"],
["Inimese suurim siseorgan on see","maks"],
["Päikesevalguse abil tekib nahas peamiselt see vitamiin","D-vitamiin",["vitamiin D","D"]],
["Hapnikku kannavad veres need rakud","punased verelibled",["erütrotsüüdid"]]]}],
final:{category:"Eesti linnad",clue:"See Eesti linn on tuntud oma keskaegse linnuse ja tarva kuju poolest",answer:"Rakvere"}},
{categories:[
{name:"Segapuder",clues:[
["Nädalas on nii mitu päeva","7",["seitse"]],
["Tuhat meetrit on üks see","kilomeeter"],
["Eesti lipu keskmine triip on seda värvi","must"],
["Rooma number L tähistab seda arvu","50",["viiskümmend"]],
["Kell 12 päeval on see aeg","keskpäev"]]},
{name:"Mered",clues:[
["Eesti läänerannikut uhub see meri","Läänemeri"],
["Vahemerd ja Atlandi ookeani ühendab see väin","Gibraltari väin",["Gibraltar"]],
["Maailma sügavaim teadaolev ookeanikoht on see süvik","Mariaani süvik"],
["Punane meri asub Aafrika ja selle mandri vahel","Aasia"],
["Väga soolane järv Iisraeli ja Jordaania piiril on see","Surnumeri"]]},
{name:"Kuulsad inimesed",clues:[
["Relatiivsusteooria lõi see füüsik","Albert Einstein",["Einstein"]],
["Marie Curie uuris seda nähtust","radioaktiivsus"],
["Esimene naine, kes lendas üksinda üle Atlandi ookeani, oli tema","Amelia Earhart",["Earhart"]],
["Eesti president aastatel 1992–2001 oli tema","Lennart Meri",["Meri"]],
["„Kalevala“ koostas see Soome mees","Elias Lönnrot",["Lönnrot"]]]},
{name:"Leiutised",clues:[
["Telefoni leiutajaks peetakse tavaliselt teda","Alexander Graham Bell",["Bell"]],
["Praktilise hõõglambi arendas välja tema","Thomas Edison",["Edison"]],
["Esimese mootorlennuki ehitasid need vennad","vennad Wrightid",["Wrightid","Wright"]],
["Veebi ehk World Wide Webi leiutas tema","Tim Berners-Lee",["Berners-Lee"]],
["Penitsilliini avastas see Šoti teadlane","Alexander Fleming",["Fleming"]]]},
{name:"Eesti sport",clues:[
["Erki Nool võitis olümpiakulla sellel alal","kümnevõistlus"],
["Kelly Sildaru võistleb sellel talialal","vigursuusatamine",["freestyle suusatamine"]],
["Ott Tänak on maailmameister sellel alal","autoralli",["ralli"]],
["Gerd Kanter võitis olümpiakulla sellel alal","kettaheide"],
["Jaan Kirsipuu võistles sellel alal","jalgrattasport",["jalgrattasõit"]]]}],
final:{category:"Eesti sport",clue:"See Eesti sportlane võitis 2000. aasta Sydney olümpial kümnevõistluse",answer:"Erki Nool",alts:["Nool"]}},
{categories:[
{name:"Traditsioonid",clues:[
["Jaanipäeva tähistatakse Eestis sellel kuupäeval","24. juuni",["24 juuni"]],
["Mardipäev on sellel kuupäeval","10. november",["10 november"]],
["Kadripäev on sellel kuupäeval","25. november",["25 november"]],
["Vastlapäeval süüakse traditsiooniliselt seda suppi","hernesupp"],
["Eesti jõululaual on sageli see vorst","verivorst"]]},
{name:"Loomad",clues:[
["Eesti rahvusloom on see","hunt"],
["Maailma suurim lind on see lennuvõimetu lind","jaanalind"],
["Austraalia kukkurloom, kes hüppab tagajalgadel, on see","känguru"],
["Kalad hingavad nende abil","lõpused"],
["Ainus lendav imetaja on see","nahkhiir"]]},
{name:"Kosmos",clues:[
["Päikesele lähim planeet on see","Merkuur"],
["Meie galaktika nimi on see","Linnutee"],
["Päikesesüsteemi suurim planeet on see","Jupiter"],
["Esimene tehiskaaslane kandis seda nime","Sputnik 1",["Sputnik"]],
["Kuu faasi, mil Kuu on täielikult valgustatud, nimetatakse nii","täiskuu"]]},
{name:"Matemaatika",clues:[
["7 korda 8 on see arv","56"],
["Kolmnurga nurkade summa on nii mitu kraadi","180"],
["Ruutjuur arvust 144 on see","12"],
["Arv pii on ligikaudu see","3,14",["3.14"]],
["Ainus paaris algarv on see","2",["kaks"]]]},
{name:"Eesti kultuur",clues:[
["Üldlaulupidu toimub traditsiooniliselt selles linnas","Tallinn"],
["Laulu „Mu isamaa on minu arm“ viisi kirjutas tema","Gustav Ernesaks",["Ernesaks"]],
["Filmi „Mandariinid“ režissöör on tema","Zaza Urushadze",["Urushadze"]],
["Ajalooliste romaanide autor Jaan kannab seda perekonnanime","Kross",["Jaan Kross"]],
["Eesti rahvusooper kannab seda nime","Estonia"]]}],
final:{category:"Traditsioonid",clue:"Eesti laulu- ja tantsupidu kantakse UNESCO nimekirjas selle kultuuripärandi liigi alla",answer:"vaimne kultuuripärand",alts:["immateriaalne kultuuripärand"]}}
];
