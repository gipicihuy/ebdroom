"use client";

import { Drawer as Primitive } from "@base-ui/react/drawer";
import { cva, type VariantProps } from "class-variance-authority";

export const Drawer = Primitive.Root;
export const DrawerClose = Primitive.Close;
export const DrawerTitle = Primitive.Title;
export const DrawerDescription = Primitive.Description;

const popup = cva("bottom-sheet ebd-drawer", {
  variants: { variant: { default: "", straight: "ebd-drawer--straight", inset: "ebd-drawer--inset" } },
});

export function DrawerPopup({
  children,
  className,
  variant,
  ...props
}: Omit<Primitive.Popup.Props, "className"> & VariantProps<typeof popup> & { className?: string }) {
  return (
    <Primitive.Portal keepMounted>
      <Primitive.Backdrop className="ebd-drawer-backdrop" />
      <Primitive.Viewport className="ebd-drawer-viewport">
        <Primitive.Popup {...props} className={popup({ variant, className })}>
          <div className="ebd-drawer-handle-wrap" aria-hidden="true">
            <div className="ebd-drawer-handle" />
          </div>
          {children}
        </Primitive.Popup>
      </Primitive.Viewport>
    </Primitive.Portal>
  );
}

export const DrawerPanel = Primitive.Content;
