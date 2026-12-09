import { Directive, TemplateRef, ViewContainerRef, inject, input } from '@angular/core';
import type { PermissionCode } from '../../core/auth/auth.models';

@Directive({
  selector: '[hasPermission]',
})
export class HasPermissionDirective {
  readonly hasPermission = input.required<PermissionCode | readonly PermissionCode[]>();

  private readonly templateRef = inject(TemplateRef<unknown>);
  private readonly viewContainer = inject(ViewContainerRef);
}
