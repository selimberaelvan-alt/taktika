import { LeagueId } from '../game/types';

export const FIRST_NAMES = [
  'Ahmet', 'Mehmet', 'Mustafa', 'Ali', 'Hasan', 'Hüseyin', 'İbrahim', 'Emre', 'Burak', 'Can',
  'Cengiz', 'Kerem', 'Arda', 'Ozan', 'Oğuz', 'Serkan', 'Volkan', 'Tolga', 'Umut', 'Yusuf',
  'Furkan', 'Berkay', 'Barış', 'Çağlar', 'Deniz', 'Efe', 'Enes', 'Eren', 'Gökhan', 'Hakan',
  'İrfan', 'Kaan', 'Kubilay', 'Levent', 'Merih', 'Metehan', 'Okay', 'Onur', 'Orkun', 'Ömer',
  'Salih', 'Selçuk', 'Semih', 'Sinan', 'Taylan', 'Uğurcan', 'Yunus', 'Zeki', 'Altay', 'Abdülkadir',
  'Batuhan', 'Doğan', 'Ferdi', 'Halil', 'Kenan', 'Mert', 'Necip', 'Rıdvan', 'Samet', 'Tarık',
];

export const LAST_NAMES = [
  'Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Yıldırım', 'Öztürk', 'Aydın', 'Özdemir',
  'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek',
  'Polat', 'Korkmaz', 'Erdem', 'Güneş', 'Aksoy', 'Tekin', 'Bulut', 'Uçar', 'Akın', 'Bozkurt',
  'Ünal', 'Turan', 'Sarı', 'Güler', 'Kalkan', 'Toprak', 'Ateş', 'Bayram', 'Karaca', 'Taş',
  'Esen', 'Tunç', 'Ekinci', 'Sevim', 'Akgün', 'Duman', 'Ceylan', 'Yavuz', 'Altıntop', 'Kahveci',
  'Söyüncü', 'Demiral', 'Ayhan', 'Kökçü', 'Ünder', 'Yazıcı', 'Akaydın', 'Bardakcı', 'Kabak', 'Müldür',
];

const POOLS: Record<LeagueId, { first: string[]; last: string[] }> = {
  tr: { first: FIRST_NAMES, last: LAST_NAMES },
  eng: {
    first: [
      'Jack', 'Harry', 'Oliver', 'George', 'James', 'Liam', 'Mason', 'Declan', 'Bukayo', 'Phil',
      'Jude', 'Cole', 'Marcus', 'Trent', 'Kyle', 'John', 'Luke', 'Ben', 'Jordan', 'Aaron',
      'Callum', 'Harvey', 'Lewis', 'Conor', 'Owen', 'Sam', 'Ryan', 'Adam', 'Charlie', 'Alfie',
      'Kieran', 'Morgan', 'Ethan', 'Noah', 'Jacob', 'Alex', 'Tom', 'Reece', 'Ollie', 'Max',
    ],
    last: [
      'Smith', 'Taylor', 'Brown', 'Wilson', 'Walker', 'Wright', 'Green', 'Hall', 'Wood', 'Clarke',
      'Turner', 'Hill', 'Scott', 'Cooper', 'King', 'Ward', 'Baker', 'Davies', 'Evans', 'Edwards',
      'Collins', 'Morris', 'Bell', 'Cook', 'Bailey', 'Price', 'Bennett', 'Gray', 'James', 'Watson',
      'Brooks', 'Kelly', 'Sanders', 'Foster', 'Barnes', 'Ross', 'Henderson', 'Coleman', 'Perry', 'Powell',
    ],
  },
  esp: {
    first: [
      'Carlos', 'Diego', 'Mateo', 'Lucas', 'Alejandro', 'Pablo', 'Daniel', 'Sergio', 'David', 'Javier',
      'Álvaro', 'Adrián', 'Marcos', 'Hugo', 'Martín', 'Iker', 'Unai', 'Gavi', 'Pedri', 'Ferran',
      'Rodrigo', 'Mikel', 'Dani', 'Nico', 'Marc', 'Pau', 'Raúl', 'Rubén', 'Óscar', 'Jorge',
      'Iván', 'Manuel', 'Miguel', 'Ángel', 'Víctor', 'Alberto', 'Andrés', 'Borja', 'Koke', 'Saúl',
    ],
    last: [
      'García', 'Martínez', 'López', 'Sánchez', 'González', 'Rodríguez', 'Fernández', 'Pérez', 'Gómez', 'Díaz',
      'Ruiz', 'Hernández', 'Jiménez', 'Moreno', 'Álvarez', 'Muñoz', 'Romero', 'Alonso', 'Gutiérrez', 'Navarro',
      'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina', 'Morales',
      'Suárez', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Iglesias', 'Medina',
    ],
  },
  ita: {
    first: [
      'Marco', 'Luca', 'Matteo', 'Andrea', 'Alessandro', 'Lorenzo', 'Francesco', 'Davide', 'Simone', 'Federico',
      'Nicolò', 'Giacomo', 'Stefano', 'Riccardo', 'Tommaso', 'Filippo', 'Emanuele', 'Giorgio', 'Gianluca', 'Pietro',
      'Roberto', 'Daniele', 'Fabio', 'Claudio', 'Alessio', 'Mattia', 'Samuele', 'Gabriele', 'Leonardo', 'Christian',
      'Antonio', 'Giuseppe', 'Giovanni', 'Salvatore', 'Vincenzo', 'Michele', 'Enrico', 'Paolo', 'Alberto', 'Diego',
    ],
    last: [
      'Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco',
      'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti',
      'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferrara', 'Galli', 'Martini', 'Leone',
      'Longo', 'Gentile', 'Martinelli', 'Vitale', 'Lombardo', 'Serra', 'Coppola', 'Pellegrini', 'Palumbo', 'Donati',
    ],
  },
  ger: {
    first: [
      'Lukas', 'Jonas', 'Leon', 'Finn', 'Noah', 'Paul', 'Elias', 'Felix', 'Maximilian', 'Julian',
      'Tim', 'Moritz', 'Niklas', 'Jan', 'Philipp', 'Florian', 'Tobias', 'David', 'Nico', 'Kai',
      'Joshua', 'Leroy', 'Serge', 'Thomas', 'Manuel', 'Marc', 'Timo', 'Robin', 'Pascal', 'Kevin',
      'Marcel', 'Fabian', 'Sebastian', 'Christian', 'Stefan', 'Patrick', 'Dominik', 'Benjamin', 'Dennis', 'Yannick',
    ],
    last: [
      'Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann',
      'Schäfer', 'Koch', 'Bauer', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neumann', 'Schwarz', 'Zimmermann',
      'Braun', 'Krüger', 'Hofmann', 'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Schmitz', 'Krause', 'Meier',
      'Lehmann', 'Schmid', 'Schulze', 'Maier', 'Köhler', 'Herrmann', 'König', 'Walter', 'Mayer', 'Huber',
    ],
  },
  fra: {
    first: [
      'Lucas', 'Hugo', 'Théo', 'Nathan', 'Enzo', 'Léo', 'Gabriel', 'Raphaël', 'Arthur', 'Louis',
      'Jules', 'Adam', 'Maël', 'Paul', 'Antoine', 'Mathis', 'Clément', 'Baptiste', 'Maxime', 'Romain',
      'Kylian', 'Ousmane', 'Aurélien', 'Eduardo', 'Randal', 'Marcus', 'Olivier', 'Adrien', 'Benjamin', 'Youssouf',
    ],
    last: [
      'Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent',
      'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David', 'Bertrand', 'Morel', 'Fournier', 'Girard',
      'Bonnet', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Vincent', 'Muller', 'Lefevre', 'Faure', 'Andre',
    ],
  },
  eur: {
    first: [
      'Diogo', 'João', 'Bruno', 'Rúben', 'Rafael', 'Daan', 'Sem', 'Bram', 'Milan', 'Luuk',
      'Callum', 'Liam', 'Luka', 'Marko', 'Nikola', 'Stefan', 'Jakub', 'Tomasz', 'Piotr', 'Marek',
      'Kasper', 'Mikkel', 'Sander', 'Erik', 'Viktor', 'Andrei', 'Vlad', 'Bence', 'Dávid', 'Nikos',
    ],
    last: [
      'Silva', 'Santos', 'Ferreira', 'Pereira', 'Costa', 'De Jong', 'Bakker', 'Jansen', 'Visser', 'Smit',
      'Peeters', 'Maes', 'McGregor', 'Campbell', 'Kovačić', 'Horvat', 'Petrović', 'Jovanović', 'Nowak', 'Kowalski',
      'Novák', 'Svoboda', 'Jensen', 'Nielsen', 'Hansen', 'Lindholm', 'Popescu', 'Nagy', 'Papadopoulos', 'Aliyev',
    ],
  },
};

export function namePoolFor(leagueId: LeagueId) {
  return POOLS[leagueId] ?? POOLS.tr;
}
