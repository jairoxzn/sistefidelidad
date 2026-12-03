"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ResourceForm, type ResourceFormProps } from "./resource-form";

type Props = ResourceFormProps & {
  title: string;
  description?: string;
  trigger: string;
  icon?: "plus" | "edit" | "none";
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm";
};

export function FormDialog({ title, description, trigger, icon = "plus", variant = "default", size = "default", ...form }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size={size}>
          {icon === "plus" && <Plus />}
          {icon === "edit" && <Pencil />}
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={description ? undefined : "sr-only"}>{description ?? title}</DialogDescription>
        </DialogHeader>
        <ResourceForm {...form} onSuccess={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
