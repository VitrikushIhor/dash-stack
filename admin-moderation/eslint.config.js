const eslint = require('@eslint/js')
const tseslint = require('typescript-eslint')
const angular = require('angular-eslint')
const sheriff = require('@softarc/eslint-plugin-sheriff')
const prettier = require('eslint-config-prettier')

const FORBIDDEN_FORMS_API = [
  'AbstractControl',
  'ControlValueAccessor',
  'FormArray',
  'FormBuilder',
  'FormControl',
  'FormGroup',
  'FormRecord',
  'FormsModule',
  'NG_VALUE_ACCESSOR',
  'NgModel',
  'ReactiveFormsModule',
  'UntypedFormBuilder',
  'UntypedFormControl',
  'UntypedFormGroup',
]

const FORBIDDEN_DECORATORS =
  'Input|Output|HostBinding|HostListener|ViewChild|ViewChildren|ContentChild|ContentChildren'

module.exports = tseslint.config(
  {
    // helm/ holds vendored Spartan copies (hlm- selectors, aliased inputs); generated/ is codegen output
    ignores: [
      'dist/**',
      '.angular/**',
      'coverage/**',
      'src/app/shared/generated/**',
      'src/app/shared/ui/helm/**',
    ],
  },
  {
    files: ['**/*.ts'],
    extends: [
      eslint.configs.recommended,
      ...tseslint.configs.recommended,
      ...tseslint.configs.stylistic,
      ...angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'am', style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'am', style: 'camelCase' },
      ],
      '@angular-eslint/component-max-inline-declarations': ['error', { template: 0, styles: 0 }],
      '@angular-eslint/prefer-on-push-component-change-detection': 'error',
      '@angular-eslint/prefer-standalone': 'error',
      '@angular-eslint/prefer-inject': 'error',
      '@angular-eslint/prefer-signals': 'error',
      '@angular-eslint/prefer-output-emitter-ref': 'error',
      '@angular-eslint/no-host-metadata-property': 'off',
      '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'zone.js',
              message: 'The console is zoneless. Do not import zone.js.',
            },
            {
              name: 'zone.js/testing',
              message: 'The console is zoneless. Do not import zone.js.',
            },
            {
              name: '@angular/forms',
              importNames: FORBIDDEN_FORMS_API,
              message:
                'Reactive and template-driven forms are banned. Use Signal Forms (@angular/forms/signals).',
            },
            {
              name: '@angular/core',
              importNames: ['NgModule'],
              message: 'NgModules are banned. Use standalone components.',
            },
          ],
          patterns: [
            {
              group: ['zone.js/*'],
              message: 'The console is zoneless. Do not import zone.js.',
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: `Decorator[expression.callee.name=/^(${FORBIDDEN_DECORATORS})$/]`,
          message:
            'Use input(), input.required(), output(), model(), viewChild() or the host: {} metadata instead of decorators.',
        },
        {
          selector: 'TSEnumDeclaration',
          message: 'enum is banned. Use an `as const` object with a union type.',
        },
      ],
    },
  },
  {
    ...sheriff.configs.all,
    rules: {
      ...sheriff.configs.all.rules,
      '@softarc/sheriff/dependency-rule': 'error',
      '@softarc/sheriff/deep-import': 'error',
    },
  },
  {
    files: ['**/*.spec.ts', 'src/app/testing/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      // test host components keep their template inline
      '@angular-eslint/component-max-inline-declarations': 'off',
    },
  },
  {
    files: ['**/*.html'],
    extends: [...angular.configs.templateRecommended, ...angular.configs.templateAccessibility],
    rules: {
      '@angular-eslint/template/prefer-control-flow': 'error',
      '@angular-eslint/template/prefer-ngsrc': 'error',
    },
  },
  prettier
)
