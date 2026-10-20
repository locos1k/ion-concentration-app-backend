TRUNCATE likes, solutions, users RESTART IDENTITY CASCADE;

INSERT INTO users (username, password) VALUES
  ('student', 'bb6d66e0ffc5488dc04a84cae10d5150:8b0c5d4f53a2c47f73c266184437bc4579b8ab6e555460af5ccbd8606c3060449b1f8e001b51f11d368bdf2eac058014c7db7387c8af82215ae40e98f03edee7'),
  ('anna', '089368b3f6344355c64d4f6f6e8cb09e:04208d19522fb50bbbd00743a43ec77c65c8bbbe1e5efc9670028371776fa90cc722d7244040a56f20d2cb437bec99c898855c1213dd477652ebbc69131c6062'),
  ('boris', '2ad9abe30f7be2cda023f1784e24e17a:3b50bde2d5ad002cad0fc0e5873adb3261f758fd3b964bda9d7d698dd9f05f3d7a7d2043ac4640331cb52d85e191785524da8bf978eabf735f62d2191b4ef7d2'),
  ('olga', '50fa32afe0487b33803ddc9c2d1c7bd3:7085ebb8947d0b05eb4ef262bc604b321fdf43fd857f2de2e97af67771731c2ffd096f9f4a749e71c7e5f2d205db47479b0624160e383b20fb6e7214a074bb6a');

INSERT INTO solutions
  (name, molar_concentration, ph, description, image, video, status, created_at, published_at, creator_id)
VALUES
  ('Соляная кислота', 0.1, 1,
   'Сильная одноосновная кислота. В разбавленных водных растворах диссоциирует практически полностью: HCl -> H+ + Cl-. Раствор бесцветный, сильно пахнет хлороводородом.',
   'HCl.PNG', 'hcl.MP4', 'published', now(), now(), 1),

  ('Гидроксид натрия', 0.05, 12.7,
   'Сильное однокислотное основание, в водном растворе диссоциирует нацело: NaOH -> Na+ + OH-. Растворение сопровождается сильным разогревом.',
   'NaOH.PNG', 'naoh.MP4', 'published', now(), now(), 2),

  ('Хлорид натрия', 0.2, 7,
   'Соль сильной кислоты и сильного основания, полностью диссоциирует: NaCl -> Na+ + Cl-. Среда раствора нейтральная, гидролиза нет.',
   'NaCl.PNG', 'nacl.mov', 'published', now(), now(), 3),

  ('Серная кислота', 0.01, 1.7,
   'Сильная двухосновная кислота, диссоциирует ступенчато: по первой ступени практически полностью, по второй — частично.',
   'H2SO4.PNG', 'h2so4.MP4', 'published', now(), now(), 1),

  ('Аммиак', NULL, NULL, NULL,
   'NH3.PNG', 'nh3.MP4', 'draft', now(), NULL, 1),

  ('Уксусная кислота', 0.1, 2.9,
   'Слабая одноосновная кислота, диссоциирует обратимо и незначительно: CH3COOH <-> CH3COO- + H+.',
   'CH3COOH.PNG', 'ch3cooh.MP4', 'deleted', now(), now(), 2),

  ('Фосфорная кислота', NULL, NULL, NULL,
   '', '', 'draft', now(), NULL, 2),

  ('Карбонат натрия', NULL, NULL, NULL,
   '', '', 'draft', now(), NULL, 4);

INSERT INTO likes (user_id, solution_id) VALUES
  (1, 1), (1, 2),
  (2, 1), (2, 3), (2, 4),
  (3, 1), (3, 2),
  (4, 4);
