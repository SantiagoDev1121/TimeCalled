<?php

return [
    'roles' => [
        'Admin' => ['Inicio', 'Perfil', 'Usuarios', 'Análisis', 'Clientes', 'Casos', 'Llamada', 'Chat', 'Mis notas', 'Configuración'],
        'Supervisor' => ['Inicio', 'Perfil', 'Análisis', 'Clientes', 'Casos', 'Chat', 'Mis notas', 'Configuración'],
        'Asesor' => ['Perfil', 'Clientes', 'Casos', 'Llamada', 'Chat', 'Notas', 'Configuración'],
    ],
    'clientes' => [
        'editar' => ['Admin', 'Supervisor', 'Asesor'],
        'eliminar' => ['Admin', 'Supervisor', 'Asesor'],
    ],
];
