/* Installed from 21st.dev UNMODIFIED (CLAUDE.md rule 6, docs/ui-rules.md §5). The only
   edits are the ones listed here, and none of them is visible:
     · the registry payload emitted `import type * as React` twice, once ahead of the
       "use client" directive (which silently disables it). One copy, below the directive. */
import type * as React from "react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export function DashboardCard({
	className,
	...props
}: React.ComponentProps<typeof Card>) {
	return (
		<Card
			className={cn("rounded-none bg-background shadow-none ring-0", className)}
			{...props}
		/>
	);
}
